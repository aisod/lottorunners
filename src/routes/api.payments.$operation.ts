import { createFileRoute } from "@tanstack/react-router";
import { handlePaymentRequest } from "@/lib/payments/api.server";

export const Route = createFileRoute("/api/payments/$operation")({
  server: {
    handlers: {
      POST: ({ request, params }) => handlePaymentRequest(request, params.operation),
    },
  },
});
