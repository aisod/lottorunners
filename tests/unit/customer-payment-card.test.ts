import { beforeEach, describe, expect, it } from "vitest";
import { loadSavedPaymentCard, savePaymentCard } from "@/lib/customer-payment-card";

const PAYMENT_CARD_KEY = "lr-customer-payment-card-v1";
const TEST_CARD = "4242 4242 4242 4242";

function rawStored(): string {
  return window.localStorage.getItem(PAYMENT_CARD_KEY) ?? "";
}

describe("saved payment card (AGENTS.md rule 7: never store full card numbers)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("stores only the last 4 digits", () => {
    savePaymentCard({
      cardholder: "Test",
      cardNumber: TEST_CARD,
      expiry: "12/30",
      saveForNextTime: true,
    });

    expect(rawStored()).not.toContain("4242424242424242");
    expect(rawStored()).not.toContain(TEST_CARD);
    expect(loadSavedPaymentCard()?.cardNumber).toBe("4242");
  });

  it("scrubs a full card number saved by an older version", () => {
    window.localStorage.setItem(
      PAYMENT_CARD_KEY,
      JSON.stringify({ cardholder: "Test", cardNumber: TEST_CARD, expiry: "12/30" }),
    );

    expect(loadSavedPaymentCard()?.cardNumber).toBe("4242");
    expect(rawStored()).not.toContain("4242 4242 4242");
  });
});
