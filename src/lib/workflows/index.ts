import { defineSchedule, hourly, registerWorkflows } from "@lovable.dev/workflows-sdk";
import { financeReconcile } from "./finance-reconcile";

const hourlyReconcile = defineSchedule({
  id: "finance-reconcile-hourly",
  workflow: financeReconcile,
  cadence: hourly(),
  timeZone: "America/Sao_Paulo",
  input: {},
  overlapPolicy: "skip",
});

export default registerWorkflows({ workflows: [financeReconcile], triggers: [hourlyReconcile] });
