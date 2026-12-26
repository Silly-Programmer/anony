import { randomInt } from "node:crypto";

// Names are picked at random for each thread, so they cannot be used to follow someone around.
const ADJECTIVES = `Amber Ancient Arctic Autumn Azure Bashful Blazing Bold Brave Breezy Bright Brisk Bronze Bubbly
Calm Candid Cheerful Chill Clever Cloudy Cobalt Cosmic Cozy Crafty Crimson Crispy Curious Dapper Daring Dawn
Dreamy Drifting Dusty Eager Electric Emerald Fabled Fancy Fearless Feisty Fluffy Foggy Frosty Fuzzy Gentle
Gilded Glowing Golden Groovy Happy Hazel Hidden Humble Icy Indigo Ivory Jade Jazzy Jolly Jumpy Keen Kind
Lively Lucky Lunar Magic Maple Mellow Merry Midnight Mighty Minty Misty Mossy Mystic Nimble Noble Nomad Ocean
Olive Opal Patient Peachy Pearl Peppy Plucky Polar Proud Purple Quick Quiet Quirky Radiant Rapid Restless
Roaming Rosy Royal Ruby Rustic Saffron Sandy Scarlet Secret Serene Shiny Silent Silver Sleepy Sly Snowy Solar
Sparky Spicy Spring Starry Stormy Summer Sunny Swift Teal Tidal Tiny Tranquil Twilight Velvet Violet Vivid
Wandering Whimsical Wild Windy Winter Wise Witty Zesty`.split(/\s+/);

const ANIMALS = `Albatross Alpaca Antelope Armadillo Axolotl Badger Bat Beaver Bee Bison Bobcat Buffalo Butterfly
Camel Capybara Caracal Caribou Cat Chameleon Cheetah Chinchilla Chipmunk Cobra Condor Corgi Cougar Coyote
Crab Crane Cricket Crow Cuckoo Deer Dingo Dolphin Dove Dragonfly Duck Eagle Echidna Eel Egret Elephant Elk
Falcon Ferret Finch Firefly Flamingo Fox Frog Gazelle Gecko Gibbon Giraffe Goat Goose Gorilla Hamster Hare
Hawk Hedgehog Heron Hippo Hornbill Horse Hummingbird Ibex Ibis Iguana Impala Jackal Jaguar Jellyfish Kangaroo
Kingfisher Kite Kiwi Koala Kudu Ladybird Lemur Leopard Lion Lizard Llama Lobster Lynx Macaw Magpie Manatee
Mantis Marmot Meerkat Mole Mongoose Moose Moth Myna Narwhal Newt Nightingale Ocelot Octopus Okapi Orca Oriole
Ostrich Otter Owl Panda Pangolin Panther Parrot Peacock Pelican Penguin Pheasant Phoenix Pigeon Platypus Porcupine
Puffin Puma Quail Quokka Rabbit Raccoon Ram Raven Reindeer Rhino Robin Salamander Salmon Seahorse Seal Shark
Sloth Snail Sparrow Squid Squirrel Starling Stingray Stork Swan Tapir Tiger Toucan Turtle Viper Vulture
Wallaby Walrus Weasel Whale Wolf Wombat Woodpecker Yak Zebra`.split(/\s+/);

export function randomName(taken: ReadonlySet<string> = new Set()): string {
  const pick = (list: string[]) => list[randomInt(list.length)]!;
  let name = `${pick(ADJECTIVES)} ${pick(ANIMALS)}`;
  for (let tries = 0; tries < 10 && taken.has(name); tries++) name = `${pick(ADJECTIVES)} ${pick(ANIMALS)}`;
  return name;
}
