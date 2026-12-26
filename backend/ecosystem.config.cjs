const base = { cwd: __dirname, env: { NODE_ENV: "production" }, max_restarts: 10, kill_timeout: 10000 };

module.exports = {
  apps: [
    { ...base, name: "pulse-api", script: "src/index.js", instances: 2, exec_mode: "cluster" },
    { ...base, name: "pulse-scheduler", script: "src/scheduler.js" },
    { ...base, name: "pulse-worker", script: "src/worker.js" },
    { ...base, name: "pulse-notification-worker", script: "src/notificationWorker.js" },
  ],
};
