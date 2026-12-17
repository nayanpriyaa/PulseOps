import { describe, expect, jest, test } from "@jest/globals";
import {
  createHealthCheckScheduler,
  HEALTH_CHECK_SCHEDULE,
} from "../src/services/healthCheckScheduler.js";

const service = { _id: "64b000000000000000000001", url: "https://api.example.com" };

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

describe("health check scheduler", () => {
  test("starts an initial sweep and schedules five-minute sweeps", async () => {
    const schedule = jest.fn((_expression, _callback) => ({ stop: jest.fn() }));
    const getServices = jest.fn().mockResolvedValue([service]);
    const checkService = jest.fn().mockResolvedValue(undefined);
    const scheduler = createHealthCheckScheduler({ schedule, getServices, checkService });

    await scheduler.start();

    expect(schedule).toHaveBeenCalledWith(HEALTH_CHECK_SCHEDULE, expect.any(Function));
    expect(getServices).toHaveBeenCalledTimes(1);
    expect(checkService).toHaveBeenCalledTimes(1);
    await scheduler.stop();
  });

  test("prevents overlapping checks for one service", async () => {
    const check = deferred();
    const checkStarted = deferred();
    const secondSweepLoaded = deferred();
    let serviceQueryCount = 0;
    const getServices = jest.fn(() => {
      serviceQueryCount += 1;
      if (serviceQueryCount === 2) secondSweepLoaded.resolve();
      return Promise.resolve([service]);
    });
    const checkService = jest.fn(() => {
      checkStarted.resolve();
      return check.promise;
    });
    const scheduler = createHealthCheckScheduler({
      schedule: () => ({ stop: jest.fn() }),
      getServices,
      checkService,
    });

    const initial = scheduler.start();
    // Wait for the first sweep to reach the checker before starting a second sweep.
    await checkStarted.promise;
    const overlappingSweep = scheduler.runSweep();
    await secondSweepLoaded.promise;
    // Let the second sweep continue past getServices and encounter the in-flight guard.
    await new Promise((resolve) => setImmediate(resolve));

    expect(checkService).toHaveBeenCalledTimes(1);
    check.resolve();
    await Promise.all([initial, overlappingSweep]);
    await scheduler.stop();
  });

  test("shutdown stops future ticks and waits for active checks", async () => {
    const check = deferred();
    const cronStop = jest.fn();
    const schedule = jest.fn(() => ({ stop: cronStop }));
    const scheduler = createHealthCheckScheduler({
      schedule,
      getServices: async () => [service],
      checkService: () => check.promise,
      shutdownTimeoutMs: 100,
    });

    const initial = scheduler.start();
    await Promise.resolve();
    const stopped = scheduler.stop();
    check.resolve();

    await initial;
    expect(await stopped).toEqual({ drained: true, remainingChecks: 0 });
    expect(cronStop).toHaveBeenCalledTimes(1);
    await scheduler.runSweep();
    expect(schedule).toHaveBeenCalledTimes(1);
  });

  test("aborts active checks after the bounded shutdown wait", async () => {
    let checkSignal;
    const scheduler = createHealthCheckScheduler({
      schedule: () => ({ stop: jest.fn() }),
      getServices: async () => [service],
      checkService: (_service, { signal }) => {
        checkSignal = signal;
        return new Promise(() => {});
      },
      shutdownTimeoutMs: 5,
      abortGracePeriodMs: 1,
    });

    const initial = scheduler.start();
    await Promise.resolve();
    const result = await scheduler.stop();

    expect(result.drained).toBe(false);
    expect(checkSignal.aborted).toBe(true);
    // The underlying checker may ignore AbortSignal; shutdown still has a bound.
    void initial;
  });
});
