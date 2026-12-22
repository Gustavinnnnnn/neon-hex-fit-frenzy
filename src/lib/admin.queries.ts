import {queryOptions} from '@tanstack/react-query';
import {getAdminAccess,getAdminReport} from './admin.functions';
import type {Permission} from './admin-contract';
export function retryAdminRead(failureCount:number,error:Error) {
 return failureCount<2 && /NetworkError|Failed to fetch|Load failed|Network request failed/i.test(error.message);
}
export const adminAccessQuery=(userId:string)=>queryOptions({queryKey:['admin-access',userId],queryFn:()=>getAdminAccess(),staleTime:15000,retry:retryAdminRead});
export const adminReportQuery=(userId:string,section:Permission,days:number,search:string,page:number)=>queryOptions({queryKey:['admin-report',userId,section,days,search,page],queryFn:()=>getAdminReport({data:{section,days,search,page}}),staleTime:15000,retry:retryAdminRead});
