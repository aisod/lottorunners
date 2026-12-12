import { Image } from "react-native";

const illustrations = {
  logo: require("../../assets/lotto-runners-logo.png"),
  ride: require("../../assets/car.png"),
  delivery: require("../../assets/bike.png"),
  truck: require("../../assets/truck.png"),
  smallTruck: require("../../assets/mini-truck.png"),
  errand: require("../../assets/shop.png"),
  queue: require("../../assets/queue.png"),
  document: require("../../assets/document.png"),
  pensioner: require("../../assets/elderly.png"),
  special: require("../../assets/special.png"),
};

export function BrandArt({ name, size }: { name: keyof typeof illustrations; size: number }) {
  return (
    <Image
      source={illustrations[name]}
      accessible={name === "logo"}
      accessibilityLabel={name === "logo" ? "Lotto Runners" : undefined}
      resizeMode="contain"
      style={{ width: size, height: size }}
    />
  );
}
