import { createFileRoute } from "@tanstack/react-router";
import { handleMapsRequest } from "@/lib/google/maps.server";

export const Route = createFileRoute("/api/maps/$operation")({
  server: {
    handlers: {
      POST: ({ request, params }) => handleMapsRequest(request, params.operation),
    },
  },
});
