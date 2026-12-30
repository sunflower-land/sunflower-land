export function getYieldColour(yieldAmount: number) {
  if (yieldAmount < 2) {
    return "white";
  }

  if (yieldAmount < 10) {
    return "#ffeb37"; // Yellow
  }

  return "#71e358"; // Green
}
