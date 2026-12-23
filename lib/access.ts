const grants = {
  visitor: ["browse"],
  client: ["browse", "order", "history", "cancel"],
  manager: ["menu", "sales"],
  kitchen: ["prepare"],
  courier: ["take", "deliver"],
  dispatcher: ["assign"],
  support: ["incident"],
  finance: ["reconcile"],
  admin: ["roles"],
  coordinator: ["group"],
} as const;
export type Role = keyof typeof grants;
export type Action = (typeof grants)[Role][number];
export function can(
  actor: { role: Role; id: string; restaurant?: string },
  action: Action,
  resource?: { owner?: string; restaurant?: string; courier?: string },
) {
  if (!(grants[actor.role] as readonly string[]).includes(action)) return false;
  switch (actor.role) {
    case "client":
      return (
        !["history", "cancel"].includes(action) || resource?.owner === actor.id
      );
    case "manager":
    case "kitchen":
      return !!actor.restaurant && actor.restaurant === resource?.restaurant;
    case "courier":
      return action === "take" && !resource?.courier
        ? true
        : resource?.courier === actor.id;
    default:
      return true;
  }
}
