import type {
  AnimalFoodName,
  AnimalMedicineName,
  LoveAnimalItem,
} from "features/game/types/game";
import type { BeetleName } from "features/game/types/beetles";

import { ITEM_DETAILS } from "features/game/types/images";
// TODO: Add love items

type RequestItem =
  | AnimalFoodName
  | AnimalMedicineName
  | LoveAnimalItem
  | BeetleName;

export const ANIMAL_REQUEST_IMAGES: Record<
  RequestItem,
  { src: string; width: number; height: number }
> = {
  "Kernel Blend": {
    src: ITEM_DETAILS["Kernel Blend"].image,
    width: 16,
    height: 16,
  },
  Hay: {
    src: ITEM_DETAILS.Hay.image,
    width: 16,
    height: 16,
  },
  "Barn Delight": {
    src: ITEM_DETAILS["Barn Delight"].image,
    width: 12,
    height: 16,
  },
  NutriBarley: {
    src: ITEM_DETAILS.NutriBarley.image,
    width: 15,
    height: 16,
  },
  "Mixed Grain": {
    src: ITEM_DETAILS["Mixed Grain"].image,
    width: 16,
    height: 15,
  },
  Omnifeed: {
    src: ITEM_DETAILS.Omnifeed.image,
    width: 11,
    height: 16,
  },
  "Basic Slop": {
    src: ITEM_DETAILS["Basic Slop"].image,
    width: 14,
    height: 12,
  },
  "Hearty Slop": {
    src: ITEM_DETAILS["Hearty Slop"].image,
    width: 14,
    height: 18,
  },
  "Rich Slop": {
    src: ITEM_DETAILS["Rich Slop"].image,
    width: 16,
    height: 16,
  },
  "Gourmet Slop": {
    src: ITEM_DETAILS["Gourmet Slop"].image,
    width: 14,
    height: 16,
  },
  "Petting Hand": {
    src: ITEM_DETAILS["Petting Hand"].image,
    width: 14,
    height: 14,
  },
  Brush: {
    src: ITEM_DETAILS.Brush.image,
    width: 15,
    height: 16,
  },
  "Green Beetle": {
    src: ITEM_DETAILS["Green Beetle"].image,
    width: 14,
    height: 14,
  },
  "Blue Beetle": {
    src: ITEM_DETAILS["Blue Beetle"].image,
    width: 14,
    height: 14,
  },
  "Pink Beetle": {
    src: ITEM_DETAILS["Pink Beetle"].image,
    width: 14,
    height: 14,
  },
  "Amber Beetle": {
    src: ITEM_DETAILS["Amber Beetle"].image,
    width: 14,
    height: 14,
  },
  "Music Box": {
    src: ITEM_DETAILS["Music Box"].image,
    width: 16,
    height: 17,
  },
};
