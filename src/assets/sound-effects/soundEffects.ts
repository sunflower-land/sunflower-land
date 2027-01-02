/**
 * Sound effects are not stored in this repository
 *
 * The `sfx/clay-farm` files are generated: their prompts are in
 * scripts/sound/manifest.json (see scripts/sound/README.md).
 */

import { CONFIG } from "lib/config";

export type Footsteps = "dirt_footstep" | "wood_footstep";

export const SOUNDS = {
  ui: {
    hud: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/ui_open.m4a`,
    button: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/button.m4a`,
    close: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/ui_close.m4a`,
    travel: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/travel.m4a`,
    profile: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/profile.m4a`,
    inventory: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/basket.m4a`,
    copypaste: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/copy.m4a`,
    sfl: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/coins.m4a`,
  },
  footsteps: {
    dirt: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/footsteps_dirt.m4a`,
    wood: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/footsteps_wood.m4a`,
  },
  loops: {
    fire: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/fire.m4a`,
    nature_1: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/village_birds.m4a`,
  },
  notifications: {
    level_up: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/level_up.m4a`,
  },
  animals: {
    chicken_collect: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/chicken.m4a`,
    cow_collect: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/cow.m4a`,
    sheep_collect: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/sheep.m4a`,
    pig_collect: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/pig.m4a`,
    pig_feed: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/pig_feed.m4a`,
    pig_cure: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/pig_cure.m4a`,
    produce_drop: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/produce_drop.m4a`,
    feed_animal: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/feed_animal.m4a`,
    cure_animal: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/cure_animal.m4a`,
    morning_rooster: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/rooster.m4a`,
  },
  buildings: {
    barn: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/barn.m4a`,
    kitchen: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/kitchen.m4a`,
    shop: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/shop.m4a`,
  },
  resources: {
    harvest: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/harvest.m4a`,
    plant: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/plant.m4a`,
    mining: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/mining.m4a`,
    mining_fall: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/mining_fall.m4a`,
    chop: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/chop.m4a`,
    tree_fall: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/tree_fall.m4a`,
    mushroom_1: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/mushroom_1.m4a`,
    mushroom_2: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/mushroom_2.m4a`,
    mushroom_3: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/mushroom_3.m4a`,
  },
  misc: {
    fountain: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/fountain.m4a`,
    mom_observatory_animation_sounds: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/observatory.m4a`,
  },
  /** What a player's action results in: see lib/utils/actionSounds. */
  actions: {
    buy: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/buy.m4a`,
    claim_reward: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/claim_reward.m4a`,
    confirm: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/confirm.m4a`,
    refuse: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/refuse.m4a`,
    refuse_tree: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/refuse_tree.m4a`,
    place_item: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/place_item.m4a`,
    pickup_item: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/pickup_item.m4a`,
    speed_up: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/speed_up.m4a`,
    upgrade: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/upgrade.m4a`,
    unlock: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/unlock.m4a`,
    expand_land: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/expand_land.m4a`,
    equip: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/equip.m4a`,
    craft_start: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/craft_start.m4a`,
    craft_collect: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/craft_collect.m4a`,
    cook_start: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/cook_start.m4a`,
    cook_collect: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/cook_collect.m4a`,
    compost_start: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/compost_start.m4a`,
    compost_collect: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/compost_collect.m4a`,
    pet: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/pet.m4a`,
    fertilise: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/fertilise.m4a`,
    water: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/water.m4a`,
    deliver: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/deliver.m4a`,
    portal: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/portal.m4a`,
    chat: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/chat.m4a`,
    gift: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/gift.m4a`,
    fish_cast: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/fish_cast.m4a`,
    fish_bite: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/fish_bite.m4a`,
    fish_catch: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/fish_catch.m4a`,
    fish_escape: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/fish_escape.m4a`,
    honey: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/honey.m4a`,
    cheer: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/cheer.m4a`,
    poof: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/poof.m4a`,
    oil: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/oil.m4a`,
    boing: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/boing.m4a`,
    paint: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/paint.m4a`,
    ready: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/ready.m4a`,
    banner: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/banner.m4a`,
    // Stems layered over a big moment's own sound: see lib/utils/actionSounds
    sparkle: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/sparkle.m4a`,
    bloom: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/bloom.m4a`,
    fanfare: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/fanfare.m4a`,
  },
  desert: {
    dig: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/dig.m4a`,
    drill: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/drill.m4a`,
    reveal: `${CONFIG.PROTECTED_IMAGE_URL}/sfx/clay-farm/treasure.m4a`,
  },
};
