export async function writeAdminAudit(db, actor, entity, entityId, action, details = {}) {
  await db.collection("admin_audit_logs").insertOne({
    actorId: actor.id,
    actorUsername: actor.username,
    actorDisplayName: actor.displayName,
    actorRole: actor.role,
    entity,
    entityId: String(entityId),
    action,
    details,
    createdAt: new Date(),
  });
}
