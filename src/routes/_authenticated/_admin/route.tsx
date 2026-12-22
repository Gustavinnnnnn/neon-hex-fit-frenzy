import {createFileRoute,Outlet,redirect} from '@tanstack/react-router';
import {adminAccessQuery} from '@/lib/admin.queries';
export const Route=createFileRoute('/_authenticated/_admin')({beforeLoad:async({context})=>{
 const adminAccess=await context.queryClient.fetchQuery(adminAccessQuery(context.userId));
 if(!adminAccess.role)throw redirect({to:'/plataforma'});
 return {adminAccess};
},component:Outlet});
