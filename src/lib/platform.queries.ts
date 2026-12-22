import { queryOptions } from "@tanstack/react-query";
import { getPlatform } from "./platform.functions";
export const platformQuery = (userId: string) =>
  queryOptions({ queryKey: ["platform", userId], queryFn: () => getPlatform(), staleTime: 15000 });
