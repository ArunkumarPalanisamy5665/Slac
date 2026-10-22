import { SetMetadata } from "@nestjs/common";
import { WorkspaceRole } from "@prisma/client";

export const WORKSPACE_ROLES_KEY = "workspaceRoles";
export const Roles = (...roles: WorkspaceRole[]) =>
  SetMetadata(WORKSPACE_ROLES_KEY, roles);
