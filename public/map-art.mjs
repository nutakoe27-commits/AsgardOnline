// Fixed slots keep artwork independent of the order of the rules catalogue.
const catalogue = {
  units: [
    "Worker", "Settler", "Scout", "Warrior",
    "Maori Warrior", "Jaguar", "Brute", "Archer",
    "Bowman", "Slinger", "Atlatlist", "Skirmisher",
    "Work Boats", "Trireme", "Quinquereme", "Dromon",
    "Galley", "Chariot Archer", "War Chariot", "Horse Archer",
    "War Elephant", "Spearman", "Hoplite", "Persian Immortal",
    "Battering Ram", "Pictish Warrior", "Marauder", "Horseman",
    "Companion Cavalry", "African Forest Elephant", "Cataphract", "Catapult",
    "Ballista", "Composite Bowman", "Swordsman", "Legion",
    "Mohawk Warrior", "Pikeman", "Landsknecht", "Galleass",
    "Knight", "Camel Archer", "Conquistador", "Naresuan's Elephant",
    "Mandekalu Cavalry", "Keshik", "Crossbowman", "Chu-Ko-Nu",
    "Longbowman", "Trebuchet", "Hwach'a", "Longswordsman",
    "Samurai", "Berserker", "Caravel", "Turtle Ship",
    "Musketman", "Musketeer", "Janissary", "Minuteman",
    "Tercio", "Privateer", "Sea Beggar", "Frigate",
    "Ship of the Line", "Lancer", "Sipahi", "Hakkapeliitta",
    "Cannon", "Gatling Gun", "Rifleman", "Norwegian Ski Infantry",
    "Carolean", "Mehal Sefari", "Cavalry", "Cossack",
    "Hussar", "Ironclad", "Artillery", "Submarine",
    "Great War Infantry", "Foreign Legion", "Triplane", "Great War Bomber",
    "Infantry", "Carrier", "Battleship", "Machine Gun",
    "Anti-Aircraft Gun", "Landship", "Destroyer", "Marine",
    "Fighter", "Zero", "Bomber", "B17",
    "Paratrooper", "Tank", "Panzer", "Anti-Tank Gun",
    "Atomic Bomb", "Rocket Artillery", "Mobile SAM", "Guided Missile",
    "Nuclear Missile", "Helicopter Gunship", "Nuclear Submarine", "Mechanized Infantry",
    "Missile Cruiser", "Modern Armor", "Jet Fighter", "Giant Death Robot",
    "Stealth Bomber", "Great Artist", "Great Scientist", "Great Merchant",
    "Great Engineer", "Great Prophet", "Great General", "Khan",
    "Great Admiral", "Missionary", "Inquisitor", "SS Booster",
    "SS Cockpit", "SS Engine", "SS Stasis Chamber"
  ],
  buildings: [
    "Palace", "Monument", "Stele", "Granary",
    "Shrine", "Pyramid", "Temple of Artemis", "Stone Works",
    "Stonehenge", "Library", "Paper Maker", "The Great Library",
    "Circus", "Water Mill", "Floating Gardens", "Walls",
    "Walls of Babylon", "The Pyramids", "Mausoleum of Halicarnassus", "Barracks",
    "Krepost", "Statue of Zeus", "Lighthouse", "The Great Lighthouse",
    "Stable", "Circus Maximus", "Courthouse", "Hanging Gardens",
    "Colosseum", "Terracotta Army", "Temple", "Burial Tomb",
    "Mud Pyramid Mosque", "National College", "The Oracle", "Amphitheater",
    "National Epic", "Market", "Bazaar", "Mint",
    "Petra", "Aqueduct", "Great Wall", "Heroic Epic",
    "Colossus", "Garden", "Hagia Sophia", "Great Mosque of Djenne",
    "Grand Temple", "Chichen Itza", "National Treasury", "Machu Picchu",
    "Workshop", "Longhouse", "Forge", "Harbor",
    "University", "Wat", "Oxford University", "Angkor Wat",
    "Castle", "Mughal Fort", "Alhambra", "Ironworks",
    "Notre Dame", "Armory", "Observatory", "Opera House",
    "Ceilidh Hall", "Sistine Chapel", "Bank", "Satrap's Court",
    "Constabulary", "Forbidden Palace", "Theatre", "Leaning Tower of Pisa",
    "Himeji Castle", "Seaport", "Hermitage", "Taj Mahal",
    "Porcelain Tower", "Windmill", "Coffee House", "Arsenal",
    "Kremlin", "Museum", "The Louvre", "Public School",
    "Factory", "Big Ben", "Military Academy", "Brandenburg Gate",
    "Hospital", "Stock Exchange", "Hydro Plant", "Police Station",
    "Stadium", "Broadcast Tower", "Eiffel Tower", "National Intelligence Agency",
    "Military Base", "Statue of Liberty", "Neuschwanstein", "Research Lab",
    "Cristo Redentor", "Medical Lab", "Manhattan Project", "Pentagon",
    "Solar Plant", "Recycling Center", "Sydney Opera House", "Nuclear Plant",
    "Apollo Program", "Great Firewall", "CN Tower", "Bomb Shelter",
    "Hubble Space Telescope", "Spaceship Factory", "United Nations", "Utopia Project",
    "Cathedral", "Monastery", "Mosque", "Pagoda"
  ],
  resources: [
    "Cattle", "Sheep", "Deer", "Bananas",
    "Wheat", "Stone", "Fish", "Horses",
    "Iron", "Coal", "Oil", "Aluminum",
    "Uranium", "Furs", "Cotton", "Dyes",
    "Gems", "Gold Ore", "Silver", "Incense",
    "Ivory", "Silk", "Spices", "Wine",
    "Sugar", "Marble", "Whales", "Pearls",
    "Jewelry", "Porcelain", "Citrus", "Copper",
    "Crab", "Salt", "Truffles"
  ],
  improvements: [
    "Farm", "Lumber mill", "Mine", "Trading post",
    "Camp", "Oil well", "Offshore Platform", "Pasture",
    "Plantation", "Quarry", "Fishing Boats", "Fort",
    "Road", "Railroad", "Remove Forest", "Remove Jungle",
    "Remove Fallout", "Remove Marsh", "Remove Road", "Remove Railroad",
    "Cancel improvement order", "Repair", "Academy", "Landmark",
    "Manufactory", "Customs house", "Holy site", "Citadel",
    "Moai", "Terrace farm", "Polder", "Ancient ruins",
    "City ruins", "City center", "Barbarian encampment"
  ],
  sites: [
    "Viking royal capital", "Fortified independent market town", "Hamlet at a silver mine", "Raiders camp with a bonfire",
    "Ancient sacred standing stones", "Uncharted fjord mist", "Golden crown on a cushion"
  ],
};
catalogue.sites.push('Besieged walls', 'Raider warband');
catalogue.terrain = ['Old Faithful', 'Mount Fuji', 'Cerro de Potosi', 'Krakatoa', 'Great Barrier Reef', 'El Dorado'];
export const emblems = Object.entries(catalogue).flatMap(([group, names]) =>
  names.map(name => ({ group, name }))
);
export const sheetNames = Array.from({ length: 9 }, (_, i) => 'seals-' + i);
const slots = new Map(emblems.map(({ group, name }, slot) => [group + '/' + name, slot]));
export const sheetColumns = sheet => sheet === 'land' ? 4 : 16;
export const sheetRows = sheet => sheet === 'land' ? 4 : Math.ceil(emblems.length / 16);
export function artCell(group, name, era = 0) {
  const slot = slots.get(group + '/' + name);
  return slot === undefined ? null : { sheet: sheetNames[era] || sheetNames[0], slot };
}
export function artClass(group, name) {
  const cell = artCell(group, name);
  return cell ? 'emblem ecol-' + (cell.slot % 16) + ' erow-' + Math.floor(cell.slot / 16) : '';
}
const biomes = ['Grassland', 'Plains', 'Forest', 'Hill', 'Mountain', 'Desert', 'Coast', 'Ocean'];
export function landSlot(terrain, variant) {
  const biome = biomes.indexOf(terrain);
  return biome < 0 ? -1 : biome * 2 + (variant & 1);
}
