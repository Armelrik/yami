const grants = {
  visitor: ["browse"],
  client: ["browse", "order", "history"],
  manager: ["menu", "sales"],
  kitchen: ["prepare"],
  courier: ["deliver"],
  dispatcher: ["assign"],
  support: ["incident"],
  finance: ["reconcile"],
  admin: ["roles"],
  coordinator: ["group"],
} as const;
type Role = keyof typeof grants;
type Action = (typeof grants)[Role][number];
export function can(
  actor: { role: Role; id: string; restaurant?: string },
  action: Action,
  resource?: { owner?: string; restaurant?: string; courier?: string },
) {
  if (!(grants[actor.role] as readonly string[]).includes(action)) return false;
  switch (actor.role) {
    case "client":
      return action !== "history" || resource?.owner === actor.id;
    case "manager":
    case "kitchen":
      return !!actor.restaurant && actor.restaurant === resource?.restaurant;
    case "courier":
      return resource?.courier === actor.id;
    default:
      return true;
  }
}
