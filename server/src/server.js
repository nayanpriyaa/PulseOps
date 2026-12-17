import dotenv from "dotenv";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import app from "./app.js";
import connectDB from "./config/database.js";
import { startHealthCheckScheduler } from "./services/healthCheckScheduler.js";

dotenv.config();

export async function startServer({
  port = process.env.PORT || 5000,
  connect = connectDB,
  createScheduler = startHealthCheckScheduler,
  httpApp = app,
} = {}) {
  await connect();
  const scheduler = createScheduler();
  const server = httpApp.listen(port);

  try {
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
  } catch (error) {
    await scheduler.stop();
    await mongoose.disconnect();
    throw error;
  }

  let shutdownPromise;
  const shutdown = () => {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      const schedulerResult = await scheduler.stop();
      await new Promise((resolve) => {
        if (!server.listening) return resolve();

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          clearTimeout(closeTimer);
          resolve();
        };
        const closeTimer = setTimeout(() => {
          server.closeAllConnections?.();
          finish();
        }, 10_000);
        closeTimer.unref?.();
        server.close(finish);
      });
      await mongoose.disconnect();
      return schedulerResult;
    })();
    return shutdownPromise;
  };

  return { server, scheduler, shutdown };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const runningServer = await startServer();
  console.log(`PulseOps API running on port ${runningServer.server.address().port}`);

  let shuttingDown = false;
  const handleSignal = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received; shutting down PulseOps API`);
    void runningServer.shutdown().then(
      () => { process.exitCode = 0; },
      (error) => {
        console.error("Server shutdown failed:", error.message);
        process.exitCode = 1;
      },
    );
  };

  process.once("SIGINT", handleSignal);
  process.once("SIGTERM", handleSignal);
}
