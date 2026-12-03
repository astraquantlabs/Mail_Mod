export type StaffRoleCandidate={id:string;managed:boolean};
export function validateStaffRoleSelection(role:StaffRoleCandidate|null,everyoneRoleId:string):"missing"|"everyone"|"managed"|null{
 if(!role)return "missing";
 if(role.id===everyoneRoleId)return "everyone";
 if(role.managed)return "managed";
 return null;
}