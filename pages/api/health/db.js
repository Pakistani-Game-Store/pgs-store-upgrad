import { getDb } from "../../../lib/mongodb";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const db = await getDb();
    await db.command({ ping: 1 });

    return res.status(200).json({
      ok: true,
      database: db.databaseName,
    });
  } catch (error) {
    console.error("[db-health] MongoDB connection check failed:", error.message);

    return res.status(503).json({
      ok: false,
      error: "Database connection unavailable",
    });
  }
}
