import { queryOptions } from "@tanstack/react-query";
import { getFinance, getFinanceReport, getGatewayStatus, getLimits, type FINANCE_SECTIONS } from "./finance.functions";

export const financeQuery = (userId: string) => queryOptions({ queryKey: ["finance", userId], queryFn: () => getFinance(), staleTime: 5000 });
export type FinanceSection = (typeof FINANCE_SECTIONS)[number];
export type ReportFilters = { days: number; bucket: "day" | "week" | "month"; status: string; search: string; page: number };
export const financeReportQuery = (userId: string, section: FinanceSection, filters: ReportFilters) =>
  queryOptions({
    queryKey: ["admin-report", userId, "real", section, filters],
    queryFn: () => getFinanceReport({ data: { section, ...filters } }),
    staleTime: 15000,
  });
export const gatewayStatusQuery = (userId: string) => queryOptions({ queryKey: ["admin-report", userId, "gateway"], queryFn: () => getGatewayStatus(), staleTime: 60000 });
export const limitsQuery = (userId: string) => queryOptions({ queryKey: ["admin-report", userId, "limits"], queryFn: () => getLimits(), staleTime: 15000 });
