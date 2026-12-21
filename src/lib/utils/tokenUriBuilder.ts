import {
  type BumpkinBody,
  type BumpkinHat,
  type BumpkinNecklace,
  type BumpkinPant,
  type BumpkinSecondaryTool,
  type BumpkinShirt,
  type BumpkinShoe,
  type BumpkinTool,
  type BumpkinHair,
  type BumpkinBackground,
  type BumpkinCoat,
  ITEM_IDS,
  type BumpkinItem,
  type BumpkinSuit,
  type BumpkinOnesie,
  type BumpkinWings,
  type BumpkinDress,
  ITEM_NAMES,
  type BumpkinBeard,
  type BumpkinAura,
  type BumpkinEyes,
  type BumpkinMouth,
} from "features/game/types/bumpkin";
import { getWearableArtId } from "features/game/types/wearableReplicas";

/** A replica is drawn as its original. */
const getArtId = (name: BumpkinItem) => getWearableArtId(ITEM_IDS[name]);

export type BumpkinParts = {
  background?: BumpkinBackground;
  hair?: BumpkinHair;
  body?: BumpkinBody;
  shirt?: BumpkinShirt;
  pants?: BumpkinPant;
  shoes?: BumpkinShoe;
  tool?: BumpkinTool;
  necklace?: BumpkinNecklace;
  coat?: BumpkinCoat;
  hat?: BumpkinHat;
  secondaryTool?: BumpkinSecondaryTool;
  suit?: BumpkinSuit;
  onesie?: BumpkinOnesie;
  wings?: BumpkinWings;
  dress?: BumpkinDress;
  beard?: BumpkinBeard;
  aura?: BumpkinAura;
  eyes?: BumpkinEyes;
  mouth?: BumpkinMouth;
};

enum Slots {
  Background = 0,
  Body = 1,
  Hair = 2,
  Shirt = 3,
  Pants = 4,
  Shoes = 5,
  Tool = 6,
  Hat = 7,
  Necklace = 8,
  SecondaryTool = 9,
  Coat = 10,
  Onesie = 11,
  Suit = 12,
  Wings = 13,
  Dress = 14,
  Beard = 15,
  Aura = 16,
  Eyes = 17,
  Mouth = 18,
}

export function tokenUriBuilder(parts: BumpkinParts) {
  const ids = [];

  ids[Slots.Background] = parts.background ? getArtId(parts.background) : 0;
  ids[Slots.Body] = parts.body ? getArtId(parts.body) : 0;
  ids[Slots.Hair] = parts.hair ? getArtId(parts.hair) : 0;
  ids[Slots.Shirt] = parts.shirt ? getArtId(parts.shirt) : 0;
  ids[Slots.Pants] = parts.pants ? getArtId(parts.pants) : 0;
  ids[Slots.Dress] = parts.dress ? getArtId(parts.dress) : 0;
  ids[Slots.Shoes] = parts.shoes ? getArtId(parts.shoes) : 0;
  ids[Slots.Tool] = parts.tool ? getArtId(parts.tool) : 0;
  ids[Slots.Hat] = parts.hat ? getArtId(parts.hat) : 0;
  ids[Slots.Beard] = parts.beard ? getArtId(parts.beard) : 0;
  ids[Slots.Coat] = parts.coat ? getArtId(parts.coat) : 0;
  ids[Slots.Necklace] = parts.necklace ? getArtId(parts.necklace) : 0;
  ids[Slots.Suit] = parts.suit ? getArtId(parts.suit) : 0;
  ids[Slots.Wings] = parts.wings ? getArtId(parts.wings) : 0;
  ids[Slots.Onesie] = parts.onesie ? getArtId(parts.onesie) : 0;
  ids[Slots.SecondaryTool] = parts.secondaryTool
    ? getArtId(parts.secondaryTool)
    : 0;
  ids[Slots.Aura] = parts.aura ? getArtId(parts.aura) : 0;
  ids[Slots.Eyes] = parts.eyes ? getArtId(parts.eyes) : 0;
  ids[Slots.Mouth] = parts.mouth ? getArtId(parts.mouth) : 0;

  // Trim off trailing 0s
  const lastPartIndex = [...ids].reverse().findIndex(Boolean);
  const validIds = lastPartIndex > 0 ? ids.slice(0, -lastPartIndex) : ids;

  const uriFormat = validIds.join("_");

  return uriFormat;
}

function getItemName<T>(id: number | string): T {
  return ITEM_NAMES[id] as unknown as T;
}

function getOrderedIds(parts: BumpkinParts) {
  const {
    background,
    hair,
    body,
    shirt,
    pants,
    shoes,
    tool,
    necklace,
    coat,
    hat,
    secondaryTool,
    onesie,
    suit,
    wings,
    dress,
    beard,
    aura,
    eyes,
    mouth,
  } = parts;

  const bgId = background ? getArtId(background) : 0;
  const bodyId = body ? getArtId(body) : 0;
  const hairId = hair ? getArtId(hair) : 0;
  const shirtId = shirt ? getArtId(shirt) : 0;
  const pantsId = pants ? getArtId(pants) : 0;
  const shoesId = shoes ? getArtId(shoes) : 0;
  const coatId = coat ? getArtId(coat) : 0;
  const toolId = tool ? getArtId(tool) : 0;
  const hatId = hat ? getArtId(hat) : 0;
  const neckId = necklace ? getArtId(necklace) : 0;
  const sToolId = secondaryTool ? getArtId(secondaryTool) : 0;
  const onesieId = onesie ? getArtId(onesie) : 0;
  const suitId = suit ? getArtId(suit) : 0;
  const wingsId = wings ? getArtId(wings) : 0;
  const dressId = dress ? getArtId(dress) : 0;
  const beardId = beard ? getArtId(beard) : 0;
  const auraId = aura ? getArtId(aura) : 0;
  const eyesId = eyes ? getArtId(eyes) : 0;
  const mouthId = mouth ? getArtId(mouth) : 0;

  return [
    bgId, // 0
    bodyId, // 1
    hairId, // 2
    shirtId, // 3
    pantsId, // 4
    shoesId, // 5
    toolId, // 6
    hatId, // 7
    neckId, // 8
    sToolId, // 9
    coatId, // 10
    onesieId, // 11
    suitId, // 12
    wingsId, // 13
    dressId, // 14
    beardId, //15
    auraId, //16
    eyesId, // 17
    mouthId, // 18
  ];
}

export function interpretTokenUri(tokenUri: string) {
  // Remove the baseUri (sunflower-land.com/testnet/)
  const urlParts = tokenUri.split("/");
  const tokenPart = urlParts[urlParts.length - 1];

  const parts = tokenPart.split("_");
  // Bug with web2 farm metadata
  if (parts[1] && !parts[1].startsWith("v")) {
    parts.splice(1, 1);
  }
  const [tokenId, version, ...ids] = parts.map((val) =>
    !val.startsWith("v") ? Number(val) : val,
  );

  const equipped: BumpkinParts = {
    background: getItemName<BumpkinBackground>(ids[Slots.Background]),
    body: getItemName<BumpkinBody>(ids[Slots.Body]),
    hair: getItemName<BumpkinHair>(ids[Slots.Hair]),
    shoes: getItemName<BumpkinShoe>(ids[Slots.Shoes]),
    tool: getItemName<BumpkinTool>(ids[Slots.Tool]),

    ...(ids[Slots.Shirt] && {
      shirt: getItemName<BumpkinShirt>(ids[Slots.Shirt]),
    }),
    ...(ids[Slots.Pants] && {
      pants: getItemName<BumpkinPant>(ids[Slots.Pants]),
    }),
    ...(ids[Slots.Hat] && { hat: getItemName<BumpkinHat>(ids[Slots.Hat]) }),
    ...(ids[Slots.Coat] && { coat: getItemName<BumpkinCoat>(ids[Slots.Coat]) }),
    ...(ids[Slots.Necklace] && {
      necklace: getItemName<BumpkinNecklace>(ids[Slots.Necklace]),
    }),
    ...(ids[Slots.SecondaryTool] && {
      secondaryTool: getItemName<BumpkinSecondaryTool>(
        ids[Slots.SecondaryTool],
      ),
    }),
    ...(ids[Slots.Onesie] && {
      onesie: getItemName<BumpkinOnesie>(ids[Slots.Onesie]),
    }),
    ...(ids[Slots.Suit] && {
      suit: getItemName<BumpkinSuit>(ids[Slots.Suit]),
    }),
    ...(ids[Slots.Wings] && {
      wings: getItemName<BumpkinWings>(ids[Slots.Wings]),
    }),
    ...(ids[Slots.Dress] && {
      dress: getItemName<BumpkinDress>(ids[Slots.Dress]),
    }),
    ...(ids[Slots.Beard] && {
      beard: getItemName<BumpkinBeard>(ids[Slots.Beard]),
    }),
    ...(ids[Slots.Aura] && {
      aura: getItemName<BumpkinAura>(ids[Slots.Aura]),
    }),
    ...(ids[Slots.Eyes] && {
      eyes: getItemName<BumpkinEyes>(ids[Slots.Eyes]),
    }),
    ...(ids[Slots.Mouth] && {
      mouth: getItemName<BumpkinMouth>(ids[Slots.Mouth]),
    }),
  };

  const orderedIds = getOrderedIds(equipped);

  // Trim trailing empty slots
  const fileName = `${orderedIds.join("_").replace(/(_0)+$/, "")}`;

  return { tokenId: Number(tokenId), version, equipped, fileName, orderedIds };
}
