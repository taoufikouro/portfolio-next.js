import { handleVisitRequest } from "@/lib/visits/record";

// Compteur de visites interne : route publique, en écriture seule (POST).
// Corps `{"path": "/…"}` ; réponse toujours vide. Aucune donnée personnelle
// enregistrée (voir `lib/visits/record.ts`). Les autres méthodes répondent 405.

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const status = await handleVisitRequest(request);
  return new Response(null, { status, headers: { "cache-control": "no-store" } });
}
