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
emblems.push({ group: 'units', name: 'Caravan' });
export const mapUnits = emblems.filter(({ group, name }) => group === 'units' || name === 'Raider warband');
const unitSlots = new Map(mapUnits.map(({ group, name }, slot) => [group + '/' + name, slot]));
// The collection and unit cards display each period's full die.
export const unitStandards = [
  { name: 'Круглая фибула', metal: '#f5be76', size: 73, outline: 'M50 4A46 46 0 1 1 50 96A46 46 0 1 1 50 4Z' },
  { name: 'Шестигранная монета', metal: '#f4d788', size: 72, outline: 'M27 6H73L97 50L73 94H27L3 50Z' },
  { name: 'Щит', metal: '#e4e3d2', size: 69, offset: -4, outline: 'M8 12Q30 15 50 4Q70 15 92 12V46Q91 73 50 97Q9 73 8 46Z' },
  { name: 'Раздвоенное знамя', metal: '#ffc17c', size: 68, offset: -6, outline: 'M6 7H94V20H88V96L50 79L12 96V20H6Z' },
  { name: 'Шестерня', metal: '#e3b98e', size: 72, outline: 'M40 3H60L63 13L71 16L80 11L90 21L85 31L89 40L98 42V58L88 61L85 69L90 79L79 90L69 85L61 88L58 97H42L39 88L31 85L21 90L10 79L15 69L12 61L2 58V42L12 39L15 31L10 21L21 10L31 15L39 12Z' },
  { name: 'Армейская бирка', metal: '#d6ddaa', size: 68, outline: 'M22 13H78Q96 13 96 31V69Q96 87 78 87H22Q4 87 4 69V31Q4 13 22 13Z' },
  { name: 'Треугольный знак', metal: '#b8e4cf', size: 60, offset: 12, outline: 'M43 9Q50 -1 57 9L94 75Q103 91 85 92H15Q-3 91 6 75Z' },
  { name: 'Микросхема', metal: '#a2d8f4', size: 69, outline: 'M12 12H25V4H33V12H46V4H54V12H67V4H75V12H88V25H96V33H88V46H96V54H88V67H96V75H88V88H75V96H67V88H54V96H46V88H33V96H25V88H12V75H4V67H12V54H4V46H12V33H4V25H12Z' },
  { name: 'Кристалл', metal: '#e7c9ff', size: 65, outline: 'M50 2L75 20L98 49L74 77L50 98L26 77L2 49L25 20Z' }
];
export const emblemInk = '#e6c996';
export const sheetNames = unitStandards.map((_, i) => 'seals-' + i);
const slots = new Map(emblems.map(({ group, name }, slot) => [group + '/' + name, slot]));
export const sheetColumns = sheet => sheet === 'piece-bases' ? 3 : sheet === 'land' ? 4 : 16;
export const sheetRows = sheet => sheet === 'piece-bases' ? 2 : sheet === 'land' ? 4 :
  Math.ceil((sheet === 'unit-pieces' ? mapUnits.length : emblems.length) / 16);
export function unitPieceCell(group, name) {
  const slot = unitSlots.get(group + '/' + name);
  return slot === undefined ? null : { sheet: 'unit-pieces', slot };
}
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
