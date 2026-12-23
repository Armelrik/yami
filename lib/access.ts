const grants = {
  client: ["order", "history", "cancel"],
  kitchen: ["prepare", "shop"],
  courier: ["take", "deliver"],
  admin: ["prepare", "shop", "take", "deliver", "cancel", "admin"],
} as const;
export type Role = keyof typeof grants;
export type Action = (typeof grants)[Role][number];
export function can(
  actor: { role: Role; id: string; restaurant?: string | null },
  action: Action,
  resource?: { owner?: string; restaurant?: string; courier?: string },
) {
  if (!(grants[actor.role] as readonly string[]).includes(action)) return false;
  switch (actor.role) {
    case "client":
      return action === "order" || resource?.owner === actor.id;
    case "kitchen":
      return !!actor.restaurant && actor.restaurant === resource?.restaurant;
    case "courier":
      return (
        (action === "take" && !resource?.courier) ||
        resource?.courier === actor.id
      );
    case "admin":
      return true;
  }
}
