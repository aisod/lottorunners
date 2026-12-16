export function scheduleDates(today: Date, offset: number, count: number): string[] {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset + index);
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  });
}

export function scheduleTimes(): string[] {
  return Array.from(
    { length: 48 },
    (_, index) => String(Math.floor(index / 2)).padStart(2, "0") + (index % 2 ? ":30" : ":00"),
  );
}
