const PAYMENT_CARD_KEY = "lr-customer-payment-card-v1";

export interface SavedPaymentCard {
  cardholder: string;
  cardNumber: string;
  expiry: string;
  saveForNextTime: boolean;
}

export function loadSavedPaymentCard(): SavedPaymentCard | null {
  if (typeof window === "undefined") return null;

  const raw = window.localStorage.getItem(PAYMENT_CARD_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<SavedPaymentCard>;
    if (!parsed.cardholder || !parsed.cardNumber) return null;

    const last4 = parsed.cardNumber.replace(/\D/g, "").slice(-4);
    const card: SavedPaymentCard = {
      cardholder: parsed.cardholder,
      cardNumber: last4,
      expiry: parsed.expiry ?? "",
      saveForNextTime: parsed.saveForNextTime ?? true,
    };

    if (parsed.cardNumber !== last4) savePaymentCard(card);

    return card;
  } catch {
    return null;
  }
}

export function savePaymentCard(card: SavedPaymentCard): void {
  if (typeof window === "undefined") return;

  const safeCard: SavedPaymentCard = {
    cardholder: card.cardholder,
    cardNumber: card.cardNumber.replace(/\D/g, "").slice(-4),
    expiry: card.expiry,
    saveForNextTime: card.saveForNextTime,
  };
  window.localStorage.setItem(PAYMENT_CARD_KEY, JSON.stringify(safeCard));
}

export function formatCardNumber(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

export function maskCardNumber(cardNumber: string): string {
  const digits = cardNumber.replace(/\D/g, "");
  if (digits.length < 4) return "•••• •••• •••• ••••";
  const last4 = digits.slice(-4);
  return `•••• •••• •••• ${last4}`;
}
