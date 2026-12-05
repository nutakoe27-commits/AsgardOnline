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
const index = new Map();
let number = 0;
for (const [group, names] of Object.entries(catalogue)) {
  const cells = new Map();
  for (const name of names) {
    const page = Math.floor(number / 16);
    const slot = number++ % 16;
    cells.set(name, { sheet: 'folio-' + String(page).padStart(2, '0'), slot });
  }
  index.set(group, cells);
}
const wonders = ['Old Faithful', 'Mount Fuji', 'Cerro de Potosi', 'Krakatoa', 'Great Barrier Reef', 'El Dorado'];
index.set('terrain', new Map(wonders.map((n, slot) => [n, { sheet: 'wonders', slot }])));
index.get('sites').set('Besieged walls', {sheet:'wonders',slot:6});
index.get('sites').set('Raider warband', {sheet:'wonders',slot:7});
export const artCell = (group, name) => index.get(group)?.get(name);
export function artClass(group, name) {
  const cell = artCell(group, name);
  return cell ? 'painted ' + cell.sheet + ' slot-' + cell.slot : '';
}
export const sheetNames = [...new Set([...index.values()].flatMap((cells) =>
  [...cells.values()].map((c) => c.sheet)))];
// The final catalogue leaf and the landscape studies have two rows; the others have four.
export const sheetRows = sheet => (sheet === 'folio-20' || sheet === 'wonders') ? 2 : 4;
const biomes = ['Grassland', 'Plains', 'Forest', 'Hill', 'Mountain', 'Desert', 'Coast', 'Ocean'];
export function landSlot(terrain, variant) {
  const biome = biomes.indexOf(terrain);
  return biome < 0 ? -1 : biome * 2 + (variant & 1);
}
