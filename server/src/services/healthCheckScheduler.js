import cron from "node-cron";
import MonitoredService from "../models/MonitoredService.js";
import { runHealthCheck } from "./healthCheckService.js";

export const HEALTH_CHECK_SCHEDULE = "*/5 * * * *";
export const DEFAULT_SHUTDOWN_TIMEOUT_MS = 10_000;
const ABORT_GRACE_PERIOD_MS = 250;

async function loadServices() {
  return MonitoredService.find({}, "_id url").lean();
}

function waitForTimeout(timeoutMs) {
  return new Promise((resolve) => setTimeout(resolve, timeoutMs));
}

export function createHealthCheckScheduler({
  schedule = cron.schedule,
  getServices = loadServices,
  checkService = runHealthCheck,
  shutdownTimeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS,
  abortGracePeriodMs = ABORT_GRACE_PERIOD_MS,
  onError = (error) => console.error("Health check scheduler failed:", error.message),
} = {}) {
  let isStopping = false;
  let cronTask;
  let initialSweep = Promise.resolve();
  let stopPromise;
  const inFlight = new Map();
  const activeSweeps = new Set();

  const reportError = (error) => {
    try {
      onError(error);
    } catch {
      // Logging must not break scheduler cleanup.
    }
  };

  const runService = (service) => {
    if (isStopping) return Promise.resolve();

    const serviceId = String(service._id);
    const existing = inFlight.get(serviceId);
    if (existing) return existing.promise;

    const controller = new AbortController();
    const promise = Promise.resolve()
      .then(() => checkService(service, { signal: controller.signal }))
      .catch((error) => {
        reportError(error);
      })
      .finally(() => {
        inFlight.delete(serviceId);
      });

    inFlight.set(serviceId, { controller, promise });
    return promise;
  };

  const runSweep = () => {
    if (isStopping) return Promise.resolve();

    const sweep = (async () => {
      let services;
      try {
        services = await getServices();
      } catch (error) {
        reportError(error);
        return;
      }

      if (isStopping) return;
      const checks = [];
      for (const service of services) {
        if (isStopping) break;
        checks.push(runService(service));
      }
      await Promise.allSettled(checks);
    })();

    activeSweeps.add(sweep);
    void sweep.then(
      () => activeSweeps.delete(sweep),
      (error) => {
        activeSweeps.delete(sweep);
        reportError(error);
      },
    );
    return sweep;
  };

  const waitForActiveWork = async () => {
    while (activeSweeps.size > 0 || inFlight.size > 0) {
      const pending = [
        ...activeSweeps,
        ...[...inFlight.values()].map(({ promise }) => promise),
      ];
      await Promise.allSettled(pending);
    }
  };

  return {
    start() {
      if (isStopping) return initialSweep;
      if (cronTask) return initialSweep;

      cronTask = schedule(HEALTH_CHECK_SCHEDULE, () => {
        void runSweep();
      });
      initialSweep = runSweep();
      return initialSweep;
    },

    runSweep,

    stop() {
      if (stopPromise) return stopPromise;
      isStopping = true;
      cronTask?.stop();

      stopPromise = (async () => {
        let timeout;
        const drained = await Promise.race([
          waitForActiveWork().then(() => true),
          new Promise((resolve) => {
            timeout = setTimeout(() => resolve(false), shutdownTimeoutMs);
          }),
        ]);
        clearTimeout(timeout);

        if (!drained) {
          for (const { controller } of inFlight.values()) controller.abort();
          await Promise.race([
            waitForActiveWork(),
            waitForTimeout(abortGracePeriodMs),
          ]);
        }

        return { drained, remainingChecks: inFlight.size };
      })();

      return stopPromise;
    },

    get initialSweep() {
      return initialSweep;
    },

    get inFlightCount() {
      return inFlight.size;
    },
  };
}

export function startHealthCheckScheduler(options) {
  const scheduler = createHealthCheckScheduler(options);
  scheduler.start();
  return scheduler;
}
