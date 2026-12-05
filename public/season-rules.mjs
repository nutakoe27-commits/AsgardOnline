// Rules and translations adapted under MPL-2.0. Source and contributors: reference/NOTICE.txt.
export const rules = {
 "tech": {
  "Agriculture": {
   "name": "Agriculture",
   "row": 6,
   "uniques": [
    "Starting tech"
   ],
   "ru": "Земледелие",
   "cost": 20,
   "era": "Ancient era",
   "column": 0,
   "buildingCost": 40,
   "wonderCost": 185,
   "notes": [
    "Начальная технология"
   ]
  },
  "Pottery": {
   "name": "Pottery",
   "row": 2,
   "prerequisites": [
    "Agriculture"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Гончарное дело",
   "cost": 35,
   "era": "Ancient era",
   "column": 1,
   "buildingCost": 60,
   "wonderCost": 185
  },
  "Animal Husbandry": {
   "name": "Animal Husbandry",
   "row": 5,
   "prerequisites": [
    "Agriculture"
   ],
   "ru": "Животноводство",
   "cost": 35,
   "era": "Ancient era",
   "column": 1,
   "buildingCost": 60,
   "wonderCost": 185
  },
  "Archery": {
   "name": "Archery",
   "row": 7,
   "prerequisites": [
    "Agriculture"
   ],
   "uniques": [
    "[-50]% weight to this choice for AI decisions"
   ],
   "ru": "Стрельба из лука",
   "cost": 35,
   "era": "Ancient era",
   "column": 1,
   "buildingCost": 60,
   "wonderCost": 185
  },
  "Mining": {
   "name": "Mining",
   "row": 9,
   "prerequisites": [
    "Agriculture"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Добыча руды",
   "cost": 35,
   "era": "Ancient era",
   "column": 1,
   "buildingCost": 60,
   "wonderCost": 185
  },
  "Sailing": {
   "name": "Sailing",
   "row": 1,
   "prerequisites": [
    "Pottery"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Мореходство",
   "cost": 55,
   "era": "Ancient era",
   "column": 2,
   "buildingCost": 75,
   "wonderCost": 185
  },
  "Calendar": {
   "name": "Calendar",
   "row": 2,
   "prerequisites": [
    "Pottery"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Календарь",
   "cost": 55,
   "era": "Ancient era",
   "column": 2,
   "buildingCost": 75,
   "wonderCost": 185
  },
  "Writing": {
   "name": "Writing",
   "row": 3,
   "prerequisites": [
    "Pottery"
   ],
   "uniques": [
    "Enables establishment of embassies <Civilopedia link [Tutorials/Embassies]>"
   ],
   "ru": "Письменность",
   "cost": 55,
   "era": "Ancient era",
   "column": 2,
   "buildingCost": 75,
   "wonderCost": 185
  },
  "Trapping": {
   "name": "Trapping",
   "row": 5,
   "prerequisites": [
    "Animal Husbandry"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Охота",
   "cost": 55,
   "era": "Ancient era",
   "column": 2,
   "buildingCost": 75,
   "wonderCost": 185
  },
  "The Wheel": {
   "name": "The Wheel",
   "row": 7,
   "prerequisites": [
    "Animal Husbandry",
    "Archery"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Колесо",
   "cost": 55,
   "era": "Ancient era",
   "column": 2,
   "buildingCost": 75,
   "wonderCost": 185
  },
  "Masonry": {
   "name": "Masonry",
   "row": 9,
   "prerequisites": [
    "Mining"
   ],
   "ru": "Каменная кладка",
   "cost": 55,
   "era": "Ancient era",
   "column": 2,
   "buildingCost": 75,
   "wonderCost": 185
  },
  "Bronze Working": {
   "name": "Bronze Working",
   "row": 10,
   "prerequisites": [
    "Mining"
   ],
   "uniques": [
    "[+50]% weight to this choice for AI decisions"
   ],
   "ru": "Обработка бронзы",
   "cost": 55,
   "era": "Ancient era",
   "column": 2,
   "buildingCost": 75,
   "wonderCost": 185
  },
  "Optics": {
   "name": "Optics",
   "cost": 85,
   "row": 1,
   "prerequisites": [
    "Sailing"
   ],
   "uniques": [
    "Enables embarkation for land units"
   ],
   "ru": "Оптика",
   "era": "Classical era",
   "column": 3,
   "buildingCost": 100,
   "wonderCost": 250,
   "notes": [
    "Позволяет сухопутным юнитам передвигаться по воде"
   ]
  },
  "Horseback Riding": {
   "name": "Horseback Riding",
   "row": 5,
   "prerequisites": [
    "Trapping",
    "The Wheel"
   ],
   "uniques": [
    "[+50]% weight to this choice for AI decisions"
   ],
   "ru": "Верховая езда",
   "cost": 105,
   "era": "Classical era",
   "column": 3,
   "buildingCost": 100,
   "wonderCost": 250
  },
  "Mathematics": {
   "name": "Mathematics",
   "row": 7,
   "prerequisites": [
    "The Wheel"
   ],
   "ru": "Математика",
   "cost": 105,
   "era": "Classical era",
   "column": 3,
   "buildingCost": 100,
   "wonderCost": 250
  },
  "Construction": {
   "name": "Construction",
   "row": 9,
   "prerequisites": [
    "Masonry",
    "The Wheel"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Металлоконструкции",
   "cost": 105,
   "era": "Classical era",
   "column": 3,
   "buildingCost": 100,
   "wonderCost": 250
  },
  "Philosophy": {
   "name": "Philosophy",
   "row": 2,
   "prerequisites": [
    "Writing",
    "Calendar"
   ],
   "ru": "Философия",
   "cost": 175,
   "era": "Classical era",
   "column": 4,
   "buildingCost": 100,
   "wonderCost": 250
  },
  "Drama and Poetry": {
   "name": "Drama and Poetry",
   "row": 3,
   "prerequisites": [
    "Writing"
   ],
   "ru": "Драма и поэзия",
   "cost": 175,
   "era": "Classical era",
   "column": 4,
   "buildingCost": 100,
   "wonderCost": 250
  },
  "Currency": {
   "name": "Currency",
   "row": 7,
   "prerequisites": [
    "Mathematics"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Деньги",
   "cost": 175,
   "era": "Classical era",
   "column": 4,
   "buildingCost": 100,
   "wonderCost": 250
  },
  "Engineering": {
   "name": "Engineering",
   "row": 8,
   "prerequisites": [
    "Mathematics",
    "Construction"
   ],
   "uniques": [
    "Roads connect tiles across rivers <Civilopedia link [Terrain/River]>",
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Инженерное дело",
   "cost": 175,
   "era": "Classical era",
   "column": 4,
   "buildingCost": 100,
   "wonderCost": 250
  },
  "Iron Working": {
   "name": "Iron Working",
   "row": 10,
   "prerequisites": [
    "Bronze Working"
   ],
   "uniques": [
    "[-50]% weight to this choice for AI decisions"
   ],
   "ru": "Обработка железа",
   "cost": 175,
   "era": "Classical era",
   "column": 4,
   "buildingCost": 100,
   "wonderCost": 250
  },
  "Theology": {
   "name": "Theology",
   "row": 2,
   "prerequisites": [
    "Philosophy",
    "Drama and Poetry"
   ],
   "ru": "Богословие",
   "cost": 275,
   "era": "Medieval era",
   "column": 5,
   "buildingCost": 120,
   "wonderCost": 300
  },
  "Civil Service": {
   "name": "Civil Service",
   "row": 5,
   "prerequisites": [
    "Currency",
    "Horseback Riding",
    "Drama and Poetry"
   ],
   "uniques": [
    "Enables Open Borders agreements <Civilopedia link [Tutorials/Open Borders]>",
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Госслужба",
   "cost": 275,
   "era": "Medieval era",
   "column": 5,
   "buildingCost": 120,
   "wonderCost": 300
  },
  "Guilds": {
   "name": "Guilds",
   "row": 7,
   "prerequisites": [
    "Currency"
   ],
   "uniques": [
    "Enables conversion of city production to [Gold]"
   ],
   "ru": "Гильдии",
   "cost": 275,
   "era": "Medieval era",
   "column": 5,
   "buildingCost": 120,
   "wonderCost": 300,
   "notes": [
    "Позволяет преобразовывать производство города в: Золото"
   ]
  },
  "Metal Casting": {
   "name": "Metal Casting",
   "row": 9,
   "prerequisites": [
    "Engineering",
    "Iron Working"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Литье",
   "cost": 275,
   "era": "Medieval era",
   "column": 5,
   "buildingCost": 120,
   "wonderCost": 300
  },
  "Compass": {
   "name": "Compass",
   "cost": 375,
   "row": 1,
   "prerequisites": [
    "Optics",
    "Theology"
   ],
   "uniques": [
    "[-50]% weight to this choice for AI decisions"
   ],
   "ru": "Компас",
   "era": "Medieval era",
   "column": 6,
   "buildingCost": 160,
   "wonderCost": 400
  },
  "Education": {
   "name": "Education",
   "row": 3,
   "prerequisites": [
    "Theology",
    "Civil Service"
   ],
   "uniques": [
    "Enables conversion of city production to [Science]",
    "Enables Research agreements <Civilopedia link [Tutorials/Research Agreements]>",
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Образование",
   "cost": 485,
   "era": "Medieval era",
   "column": 6,
   "buildingCost": 160,
   "wonderCost": 400,
   "notes": [
    "Позволяет преобразовывать производство города в: Наука"
   ]
  },
  "Chivalry": {
   "name": "Chivalry",
   "row": 6,
   "prerequisites": [
    "Civil Service",
    "Guilds"
   ],
   "uniques": [
    "Enables Defensive Pacts <Civilopedia link [Tutorials/Defensive Pacts]>"
   ],
   "ru": "Рыцарство",
   "cost": 485,
   "era": "Medieval era",
   "column": 6,
   "buildingCost": 160,
   "wonderCost": 400
  },
  "Machinery": {
   "name": "Machinery",
   "row": 8,
   "prerequisites": [
    "Guilds",
    "Engineering"
   ],
   "uniques": [
    "Improves movement speed on roads"
   ],
   "ru": "Машиностроение",
   "cost": 485,
   "era": "Medieval era",
   "column": 6,
   "buildingCost": 160,
   "wonderCost": 400,
   "notes": [
    "Улучшает скорость передвижения по дорогам"
   ]
  },
  "Physics": {
   "name": "Physics",
   "row": 9,
   "prerequisites": [
    "Metal Casting"
   ],
   "ru": "Физика",
   "cost": 485,
   "era": "Medieval era",
   "column": 6,
   "buildingCost": 160,
   "wonderCost": 400
  },
  "Steel": {
   "name": "Steel",
   "row": 10,
   "prerequisites": [
    "Metal Casting"
   ],
   "uniques": [
    "[-50]% weight to this choice for AI decisions"
   ],
   "ru": "Сталеварение",
   "cost": 485,
   "era": "Medieval era",
   "column": 6,
   "buildingCost": 160,
   "wonderCost": 400
  },
  "Astronomy": {
   "name": "Astronomy",
   "row": 2,
   "uniques": [
    "[+1] Movement <for [Embarked] units>",
    "Enables [Embarked] units to enter ocean tiles",
    "[+50]% weight to this choice for AI decisions"
   ],
   "prerequisites": [
    "Compass",
    "Education"
   ],
   "ru": "Астрономия",
   "cost": 780,
   "era": "Renaissance era",
   "column": 7,
   "buildingCost": 200,
   "wonderCost": 500,
   "notes": [
    "+1 к передвижению · для юнитов: Погруженные",
    "Позволяет юнитам: Погруженные выходить в океан"
   ]
  },
  "Acoustics": {
   "name": "Acoustics",
   "row": 4,
   "prerequisites": [
    "Education"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Акустика",
   "cost": 780,
   "era": "Renaissance era",
   "column": 7,
   "buildingCost": 200,
   "wonderCost": 500
  },
  "Banking": {
   "name": "Banking",
   "row": 6,
   "prerequisites": [
    "Chivalry",
    "Education"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Банковское дело",
   "cost": 780,
   "era": "Renaissance era",
   "column": 7,
   "buildingCost": 200,
   "wonderCost": 500
  },
  "Printing Press": {
   "name": "Printing Press",
   "row": 8,
   "prerequisites": [
    "Machinery",
    "Physics",
    "Chivalry"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Печатный пресс",
   "cost": 780,
   "era": "Renaissance era",
   "column": 7,
   "buildingCost": 200,
   "wonderCost": 500
  },
  "Gunpowder": {
   "name": "Gunpowder",
   "row": 10,
   "prerequisites": [
    "Physics",
    "Steel"
   ],
   "uniques": [
    "[-50]% weight to this choice for AI decisions"
   ],
   "ru": "Порох",
   "cost": 780,
   "era": "Renaissance era",
   "column": 7,
   "buildingCost": 200,
   "wonderCost": 500
  },
  "Navigation": {
   "name": "Navigation",
   "row": 2,
   "prerequisites": [
    "Astronomy"
   ],
   "ru": "Навигация",
   "cost": 1150,
   "era": "Renaissance era",
   "column": 8,
   "buildingCost": 250,
   "wonderCost": 625
  },
  "Architecture": {
   "name": "Architecture",
   "row": 4,
   "prerequisites": [
    "Acoustics",
    "Banking"
   ],
   "ru": "Архитектура",
   "cost": 1150,
   "era": "Renaissance era",
   "column": 8,
   "buildingCost": 250,
   "wonderCost": 625
  },
  "Economics": {
   "name": "Economics",
   "row": 6,
   "prerequisites": [
    "Banking",
    "Printing Press"
   ],
   "uniques": [
    "[+50]% weight to this choice for AI decisions"
   ],
   "ru": "Экономика",
   "cost": 1150,
   "era": "Renaissance era",
   "column": 8,
   "buildingCost": 250,
   "wonderCost": 625
  },
  "Metallurgy": {
   "name": "Metallurgy",
   "row": 9,
   "prerequisites": [
    "Printing Press",
    "Gunpowder"
   ],
   "uniques": [
    "[-50]% weight to this choice for AI decisions"
   ],
   "ru": "Металлургия",
   "cost": 1150,
   "era": "Renaissance era",
   "column": 8,
   "buildingCost": 250,
   "wonderCost": 625
  },
  "Chemistry": {
   "name": "Chemistry",
   "row": 10,
   "prerequisites": [
    "Gunpowder"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Химия",
   "cost": 1150,
   "era": "Renaissance era",
   "column": 8,
   "buildingCost": 250,
   "wonderCost": 625
  },
  "Archaeology": {
   "name": "Archaeology",
   "row": 2,
   "prerequisites": [
    "Navigation",
    "Architecture"
   ],
   "uniques": [
    "[+50]% weight to this choice for AI decisions"
   ],
   "ru": "Археология",
   "cost": 1600,
   "era": "Industrial era",
   "column": 9,
   "buildingCost": 300,
   "wonderCost": 750
  },
  "Scientific Theory": {
   "name": "Scientific Theory",
   "row": 4,
   "prerequisites": [
    "Architecture",
    "Economics"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Научная теория",
   "cost": 1600,
   "era": "Industrial era",
   "column": 9,
   "buildingCost": 300,
   "wonderCost": 750
  },
  "Industrialization": {
   "name": "Industrialization",
   "row": 6,
   "prerequisites": [
    "Economics"
   ],
   "uniques": [
    "[+50]% weight to this choice for AI decisions"
   ],
   "ru": "Индустриализация",
   "cost": 1600,
   "era": "Industrial era",
   "column": 9,
   "buildingCost": 300,
   "wonderCost": 750
  },
  "Rifling": {
   "name": "Rifling",
   "row": 7,
   "prerequisites": [
    "Economics",
    "Metallurgy"
   ],
   "uniques": [
    "[-50]% weight to this choice for AI decisions"
   ],
   "ru": "Нарезные стволы",
   "cost": 1600,
   "era": "Industrial era",
   "column": 9,
   "buildingCost": 300,
   "wonderCost": 750
  },
  "Military Science": {
   "name": "Military Science",
   "row": 9,
   "prerequisites": [
    "Metallurgy",
    "Chemistry"
   ],
   "ru": "Военная наука",
   "cost": 1600,
   "era": "Industrial era",
   "column": 9,
   "buildingCost": 300,
   "wonderCost": 750
  },
  "Fertilizer": {
   "name": "Fertilizer",
   "row": 10,
   "prerequisites": [
    "Chemistry"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Удобрения",
   "cost": 1600,
   "era": "Industrial era",
   "column": 9,
   "buildingCost": 300,
   "wonderCost": 750
  },
  "Biology": {
   "name": "Biology",
   "row": 2,
   "prerequisites": [
    "Archaeology",
    "Scientific Theory"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Биология",
   "cost": 2350,
   "era": "Industrial era",
   "column": 10,
   "buildingCost": 360,
   "wonderCost": 900
  },
  "Electricity": {
   "name": "Electricity",
   "row": 3,
   "prerequisites": [
    "Scientific Theory"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Электричество",
   "cost": 2350,
   "era": "Industrial era",
   "column": 10,
   "buildingCost": 360,
   "wonderCost": 900
  },
  "Steam Power": {
   "name": "Steam Power",
   "row": 6,
   "uniques": [
    "[+1] Movement <for [Embarked] units>"
   ],
   "prerequisites": [
    "Industrialization",
    "Scientific Theory",
    "Rifling"
   ],
   "ru": "Паровой двигатель",
   "cost": 2350,
   "era": "Industrial era",
   "column": 10,
   "buildingCost": 360,
   "wonderCost": 900,
   "notes": [
    "+1 к передвижению · для юнитов: Погруженные"
   ]
  },
  "Dynamite": {
   "name": "Dynamite",
   "row": 9,
   "prerequisites": [
    "Fertilizer",
    "Military Science"
   ],
   "ru": "Динамит",
   "cost": 2350,
   "era": "Industrial era",
   "column": 10,
   "buildingCost": 360,
   "wonderCost": 900
  },
  "Refrigeration": {
   "name": "Refrigeration",
   "row": 2,
   "prerequisites": [
    "Biology",
    "Electricity"
   ],
   "uniques": [
    "[-75]% weight to this choice for AI decisions"
   ],
   "ru": "Криогеника",
   "cost": 3100,
   "era": "Modern era",
   "column": 11,
   "buildingCost": 500,
   "wonderCost": 1060
  },
  "Radio": {
   "name": "Radio",
   "row": 3,
   "prerequisites": [
    "Electricity"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Радио",
   "cost": 3100,
   "era": "Modern era",
   "column": 11,
   "buildingCost": 500,
   "wonderCost": 1060
  },
  "Replaceable Parts": {
   "name": "Replaceable Parts",
   "row": 4,
   "prerequisites": [
    "Electricity",
    "Steam Power"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Стандартизация",
   "cost": 3100,
   "era": "Modern era",
   "column": 11,
   "buildingCost": 500,
   "wonderCost": 1060
  },
  "Flight": {
   "name": "Flight",
   "row": 6,
   "prerequisites": [
    "Steam Power"
   ],
   "ru": "Авиация",
   "cost": 3100,
   "era": "Modern era",
   "column": 11,
   "buildingCost": 500,
   "wonderCost": 1060
  },
  "Railroads": {
   "name": "Railroads",
   "row": 8,
   "prerequisites": [
    "Steam Power",
    "Dynamite"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Железная дорога",
   "cost": 3100,
   "era": "Modern era",
   "column": 11,
   "buildingCost": 500,
   "wonderCost": 1060
  },
  "Plastics": {
   "name": "Plastics",
   "row": 3,
   "prerequisites": [
    "Radio",
    "Replaceable Parts"
   ],
   "uniques": [
    "[+200]% weight to this choice for AI decisions"
   ],
   "ru": "Пластмассы",
   "cost": 4100,
   "era": "Modern era",
   "column": 12,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Electronics": {
   "name": "Electronics",
   "row": 5,
   "prerequisites": [
    "Replaceable Parts",
    "Flight"
   ],
   "ru": "Электроника",
   "cost": 4100,
   "era": "Modern era",
   "column": 12,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Ballistics": {
   "name": "Ballistics",
   "row": 6,
   "prerequisites": [
    "Flight"
   ],
   "ru": "Баллистика",
   "cost": 4100,
   "era": "Modern era",
   "column": 12,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Combustion": {
   "name": "Combustion",
   "row": 8,
   "prerequisites": [
    "Railroads"
   ],
   "uniques": [
    "[-50]% weight to this choice for AI decisions"
   ],
   "ru": "Двигатель ВС",
   "cost": 4100,
   "era": "Modern era",
   "column": 12,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Pharmaceuticals": {
   "name": "Pharmaceuticals",
   "row": 2,
   "prerequisites": [
    "Plastics",
    "Refrigeration"
   ],
   "ru": "Пенициллин",
   "cost": 5100,
   "era": "Atomic era",
   "column": 13,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Atomic Theory": {
   "name": "Atomic Theory",
   "row": 4,
   "prerequisites": [
    "Plastics",
    "Electronics"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Атомная теория",
   "cost": 5100,
   "era": "Atomic era",
   "column": 13,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Radar": {
   "name": "Radar",
   "row": 6,
   "prerequisites": [
    "Ballistics",
    "Electronics"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Радар",
   "cost": 5100,
   "era": "Atomic era",
   "column": 13,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Combined Arms": {
   "name": "Combined Arms",
   "row": 8,
   "prerequisites": [
    "Ballistics",
    "Combustion"
   ],
   "ru": "Общевойсковая бригада",
   "cost": 5100,
   "era": "Atomic era",
   "column": 13,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Ecology": {
   "name": "Ecology",
   "row": 2,
   "prerequisites": [
    "Atomic Theory",
    "Pharmaceuticals"
   ],
   "ru": "Экология",
   "cost": 6400,
   "era": "Atomic era",
   "column": 14,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Nuclear Fission": {
   "name": "Nuclear Fission",
   "row": 4,
   "prerequisites": [
    "Atomic Theory",
    "Radar"
   ],
   "ru": "Расщепление ядра",
   "cost": 6400,
   "era": "Atomic era",
   "column": 14,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Rocketry": {
   "name": "Rocketry",
   "row": 6,
   "prerequisites": [
    "Radar"
   ],
   "uniques": [
    "[+100]% weight to this choice for AI decisions"
   ],
   "ru": "Ракетостроение",
   "cost": 6400,
   "era": "Atomic era",
   "column": 14,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Computers": {
   "name": "Computers",
   "row": 8,
   "prerequisites": [
    "Combined Arms",
    "Radar"
   ],
   "ru": "Компьютеры",
   "cost": 6400,
   "era": "Atomic era",
   "column": 14,
   "buildingCost": 500,
   "wonderCost": 1250
  },
  "Telecommunications": {
   "name": "Telecommunications",
   "row": 2,
   "prerequisites": [
    "Ecology"
   ],
   "ru": "Телекоммуникации",
   "cost": 7700,
   "era": "Information era",
   "column": 15,
   "buildingCost": 750,
   "wonderCost": 1250
  },
  "Mobile Tactics": {
   "name": "Mobile Tactics",
   "row": 3,
   "prerequisites": [
    "Ecology",
    "Nuclear Fission"
   ],
   "ru": "Тактика мобильной войны",
   "cost": 7700,
   "era": "Information era",
   "column": 15,
   "buildingCost": 750,
   "wonderCost": 1250
  },
  "Advanced Ballistics": {
   "name": "Advanced Ballistics",
   "row": 5,
   "prerequisites": [
    "Nuclear Fission",
    "Rocketry"
   ],
   "ru": "Продвинутая баллистика",
   "cost": 7700,
   "era": "Information era",
   "column": 15,
   "buildingCost": 750,
   "wonderCost": 1250
  },
  "Satellites": {
   "name": "Satellites",
   "row": 6,
   "prerequisites": [
    "Rocketry"
   ],
   "uniques": [
    "Reveals the entire map",
    "[+200]% weight to this choice for AI decisions"
   ],
   "ru": "Спутники",
   "cost": 7700,
   "era": "Information era",
   "column": 15,
   "buildingCost": 750,
   "wonderCost": 1250,
   "notes": [
    "Открывает всю карту"
   ]
  },
  "Robotics": {
   "name": "Robotics",
   "row": 7,
   "prerequisites": [
    "Rocketry",
    "Computers"
   ],
   "ru": "Робототехника",
   "cost": 7700,
   "era": "Information era",
   "column": 15,
   "buildingCost": 750,
   "wonderCost": 1250
  },
  "Lasers": {
   "name": "Lasers",
   "row": 8,
   "prerequisites": [
    "Computers"
   ],
   "uniques": [
    "[-100]% weight to this choice for AI decisions"
   ],
   "ru": "Лазеры",
   "cost": 7700,
   "era": "Information era",
   "column": 15,
   "buildingCost": 750,
   "wonderCost": 1250
  },
  "Globalization": {
   "name": "Globalization",
   "row": 2,
   "prerequisites": [
    "Telecommunications"
   ],
   "uniques": [
    "[-100]% weight to this choice for AI decisions"
   ],
   "ru": "Глобализация",
   "cost": 8800,
   "era": "Information era",
   "column": 16,
   "buildingCost": 750,
   "wonderCost": 1250
  },
  "Particle Physics": {
   "name": "Particle Physics",
   "row": 3,
   "prerequisites": [
    "Telecommunications",
    "Mobile Tactics",
    "Advanced Ballistics"
   ],
   "ru": "Физика элементарных частиц",
   "cost": 8800,
   "era": "Information era",
   "column": 16,
   "buildingCost": 750,
   "wonderCost": 1250
  },
  "Nuclear Fusion": {
   "name": "Nuclear Fusion",
   "row": 6,
   "prerequisites": [
    "Advanced Ballistics",
    "Satellites",
    "Robotics"
   ],
   "uniques": [
    "[-100]% weight to this choice for AI decisions"
   ],
   "ru": "Ядерный синтез",
   "cost": 8800,
   "era": "Information era",
   "column": 16,
   "buildingCost": 750,
   "wonderCost": 1250
  },
  "Nanotechnology": {
   "name": "Nanotechnology",
   "row": 7,
   "prerequisites": [
    "Robotics"
   ],
   "ru": "Нанотехнологии",
   "cost": 8800,
   "era": "Information era",
   "column": 16,
   "buildingCost": 750,
   "wonderCost": 1250
  },
  "Stealth": {
   "name": "Stealth",
   "row": 8,
   "prerequisites": [
    "Robotics",
    "Lasers"
   ],
   "uniques": [
    "[-100]% weight to this choice for AI decisions"
   ],
   "ru": "Маскировка",
   "cost": 8800,
   "era": "Information era",
   "column": 16,
   "buildingCost": 750,
   "wonderCost": 1250
  },
  "Future Tech": {
   "name": "Future Tech",
   "row": 5,
   "prerequisites": [
    "Globalization",
    "Particle Physics",
    "Nuclear Fusion",
    "Nanotechnology",
    "Stealth"
   ],
   "uniques": [
    "Can be continually researched"
   ],
   "ru": "Технологии будущего",
   "cost": 9500,
   "era": "Future era",
   "column": 17,
   "buildingCost": 750,
   "wonderCost": 1250,
   "notes": [
    "Эту технологию можно исследовать многократно"
   ]
  }
 },
 "buildings": {
  "Palace": {
   "name": "Palace",
   "isNationalWonder": true,
   "production": 3,
   "science": 3,
   "gold": 3,
   "culture": 1,
   "cityStrength": 2.5,
   "cost": 0,
   "uniques": [
    "Indicates the capital city"
   ],
   "ru": "Дворец",
   "notes": [
    "Показывает, что этот город — столица империи"
   ]
  },
  "Monument": {
   "name": "Monument",
   "culture": 2,
   "cost": 40,
   "hurryCostModifier": 40,
   "maintenance": 1,
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Монумент",
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "Stele": {
   "name": "Stele",
   "replaces": "Monument",
   "uniqueTo": "Ethiopia",
   "culture": 2,
   "faith": 2,
   "cost": 40,
   "hurryCostModifier": 40,
   "maintenance": 1,
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Стела",
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "Granary": {
   "name": "Granary",
   "food": 2,
   "maintenance": 1,
   "hurryCostModifier": 25,
   "uniques": [
    "[+1 Food] from [Deer] tiles [in this city]",
    "[+1 Food] from [Bananas] tiles [in this city]",
    "[+1 Food] from [Wheat] tiles [in this city]"
   ],
   "requiredTech": "Pottery",
   "ru": "Амбар",
   "cost": 60,
   "notes": [
    "+1 пищи от клеток Олени в этом городе",
    "+1 пищи от клеток Бананы в этом городе",
    "+1 пищи от клеток Пшеница в этом городе"
   ]
  },
  "Shrine": {
   "name": "Shrine",
   "faith": 1,
   "cost": 40,
   "maintenance": 1,
   "requiredTech": "Pottery",
   "uniques": [
    "Only available <when religion is enabled>"
   ],
   "ru": "Святилище",
   "notes": [
    "Доступно только · когда религия включена"
   ]
  },
  "Pyramid": {
   "name": "Pyramid",
   "replaces": "Shrine",
   "uniqueTo": "The Maya",
   "faith": 2,
   "science": 2,
   "cost": 40,
   "maintenance": 1,
   "requiredTech": "Pottery",
   "uniques": [
    "Only available <when religion is enabled>"
   ],
   "ru": "Пирамида",
   "notes": [
    "Доступно только · когда религия включена"
   ]
  },
  "Temple of Artemis": {
   "name": "Temple of Artemis",
   "culture": 1,
   "isWonder": true,
   "greatPersonPoints": {
    "Great Engineer": 1
   },
   "uniques": [
    "[+10]% [Food] [in all cities]",
    "[+15]% Production when constructing [Archery] units [in this city]",
    "[+15]% Production when constructing [Ranged Gunpowder] units [in this city]"
   ],
   "requiredTech": "Archery",
   "ru": "Храм Артемиды",
   "cost": 185,
   "notes": [
    "+10% Еда во всех городах",
    "+15% к производству при создании юнитов: Стрельба из лука в этом городе",
    "+15% к производству при создании юнитов: Порох (дальний бой) в этом городе"
   ]
  },
  "Stone Works": {
   "name": "Stone Works",
   "happiness": 1,
   "production": 1,
   "requiredNearbyImprovedResources": [
    "Marble",
    "Stone"
   ],
   "maintenance": 1,
   "hurryCostModifier": 0,
   "uniques": [
    "Must not be on [Plains]",
    "[+1 Production] from [Stone] tiles [in this city]",
    "[+1 Production] from [Marble] tiles [in this city]"
   ],
   "requiredTech": "Calendar",
   "ru": "Каменная мастерская",
   "cost": 75,
   "notes": [
    "Не должен находиться на клетке Равнины",
    "+1 производства от клеток Камень в этом городе",
    "+1 производства от клеток Мрамор в этом городе"
   ]
  },
  "Stonehenge": {
   "name": "Stonehenge",
   "faith": 5,
   "isWonder": true,
   "greatPersonPoints": {
    "Great Engineer": 1
   },
   "requiredTech": "Calendar",
   "ru": "Стоунхендж",
   "cost": 185
  },
  "Library": {
   "name": "Library",
   "hurryCostModifier": 25,
   "maintenance": 1,
   "uniques": [
    "[+1 Science] per [2] population [in this city]"
   ],
   "requiredTech": "Writing",
   "ru": "Библиотека",
   "cost": 75,
   "notes": [
    "+1 науки за каждые 2 населения в этом городе"
   ]
  },
  "Paper Maker": {
   "name": "Paper Maker",
   "replaces": "Library",
   "uniqueTo": "China",
   "hurryCostModifier": 25,
   "gold": 2,
   "uniques": [
    "[+1 Science] per [2] population [in this city]"
   ],
   "requiredTech": "Writing",
   "ru": "Бумажная мастерская",
   "cost": 75,
   "notes": [
    "+1 науки за каждые 2 населения в этом городе"
   ]
  },
  "The Great Library": {
   "name": "The Great Library",
   "science": 3,
   "culture": 1,
   "greatPersonPoints": {
    "Great Scientist": 1
   },
   "isWonder": true,
   "requiredTech": "Writing",
   "uniques": [
    "Free Technology",
    "Gain a free [Library] [in this city]"
   ],
   "ru": "Великая библиотека",
   "cost": 185,
   "notes": [
    "Бесплатная технология",
    "Появляется бесплатная постройка Библиотека в этом городе"
   ]
  },
  "Circus": {
   "name": "Circus",
   "requiredNearbyImprovedResources": [
    "Ivory",
    "Horses"
   ],
   "happiness": 2,
   "hurryCostModifier": 25,
   "requiredTech": "Trapping",
   "ru": "Цирк",
   "cost": 75
  },
  "Water Mill": {
   "name": "Water Mill",
   "maintenance": 2,
   "food": 2,
   "production": 1,
   "hurryCostModifier": 25,
   "uniques": [
    "Must be on [River]"
   ],
   "requiredTech": "The Wheel",
   "ru": "Водяная мельница",
   "cost": 75,
   "notes": [
    "Должен находиться на клетке Река"
   ]
  },
  "Floating Gardens": {
   "name": "Floating Gardens",
   "replaces": "Water Mill",
   "uniqueTo": "Aztecs",
   "food": 2,
   "production": 1,
   "uniques": [
    "[+2 Food] from [Lakes] tiles [in this city]",
    "Must be next to [Fresh water]"
   ],
   "hurryCostModifier": 25,
   "maintenance": 1,
   "percentStatBonus": {
    "food": 15
   },
   "requiredTech": "The Wheel",
   "ru": "Плавучие сады",
   "cost": 75,
   "notes": [
    "+2 пищи от клеток Озёра в этом городе",
    "Должен быть рядом с клеткой Пресная вода"
   ]
  },
  "Walls": {
   "name": "Walls",
   "cityStrength": 5,
   "cityHealth": 50,
   "hurryCostModifier": 25,
   "requiredTech": "Masonry",
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Стены",
   "cost": 75,
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "Walls of Babylon": {
   "name": "Walls of Babylon",
   "replaces": "Walls",
   "cost": 65,
   "uniqueTo": "Babylon",
   "cityStrength": 6,
   "cityHealth": 100,
   "hurryCostModifier": 25,
   "requiredTech": "Masonry",
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Ворота Иштар",
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "The Pyramids": {
   "name": "The Pyramids",
   "culture": 1,
   "greatPersonPoints": {
    "Great Engineer": 1
   },
   "isWonder": true,
   "uniques": [
    "Can build [all] improvements at a [+25]% rate",
    "[2] free [Worker] units appear"
   ],
   "requiredTech": "Masonry",
   "ru": "Пирамиды",
   "cost": 185,
   "notes": [
    "Может строить все улучшения клеток с +25% скоростью",
    "Появляются 2 бесплатных юнитов: Рабочий"
   ]
  },
  "Mausoleum of Halicarnassus": {
   "name": "Mausoleum of Halicarnassus",
   "culture": 1,
   "greatPersonPoints": {
    "Great Merchant": 1
   },
   "isWonder": true,
   "uniques": [
    "Gain [100] [Gold] <upon expending a [Great Person] unit> <(modified by game speed)>",
    "[+2 Gold] from [Marble] tiles [in this city]",
    "[+2 Gold] from [Stone] tiles [in this city]"
   ],
   "requiredTech": "Masonry",
   "ru": "Галикарнасский мавзолей",
   "cost": 185,
   "notes": [
    "Даёт 100 Золото · при израсходовании юнита Великий человек · (в зависимости от скорости игры)",
    "+2 золота от клеток Мрамор в этом городе",
    "+2 золота от клеток Камень в этом городе"
   ]
  },
  "Barracks": {
   "name": "Barracks",
   "hurryCostModifier": 25,
   "maintenance": 1,
   "uniques": [
    "New [Military] units start with [15] XP [in this city]",
    "Destroyed when the city is captured"
   ],
   "requiredTech": "Bronze Working",
   "ru": "Казармы",
   "cost": 75,
   "notes": [
    "Новые Военный юниты начинают с 15 ОО в этом городе",
    "Уничтожается при захвате города"
   ]
  },
  "Krepost": {
   "name": "Krepost",
   "replaces": "Barracks",
   "uniqueTo": "Russia",
   "hurryCostModifier": 25,
   "maintenance": 1,
   "uniques": [
    "[-25]% Culture cost of natural border growth [in this city]",
    "[-25]% Gold cost of acquiring tiles [in this city]",
    "New [Military] units start with [15] XP [in this city]",
    "Destroyed when the city is captured"
   ],
   "requiredTech": "Bronze Working",
   "ru": "Острог",
   "cost": 75,
   "notes": [
    "-25% к затратам культуры на естественное расширение границ в этом городе",
    "-25% к затратам золота на приобретение клеток в этом городе",
    "Новые Военный юниты начинают с 15 ОО в этом городе",
    "Уничтожается при захвате города"
   ]
  },
  "Statue of Zeus": {
   "name": "Statue of Zeus",
   "culture": 1,
   "isWonder": true,
   "uniques": [
    "[+15]% Strength <for [All] units> <vs cities> <when attacking>"
   ],
   "requiredTech": "Bronze Working",
   "ru": "Статуя Зевса",
   "cost": 185,
   "notes": [
    "+15% к боевой мощи · для юнитов: Все · против городов · когда атакует"
   ]
  },
  "Lighthouse": {
   "name": "Lighthouse",
   "cost": 75,
   "hurryCostModifier": 25,
   "maintenance": 1,
   "uniques": [
    "Must be next to [Coast]",
    "[+1 Food] from [Ocean] tiles [in this city]",
    "[+1 Food] from [Coast] tiles [in this city]",
    "[+1 Food] from [Fish] tiles [in this city]"
   ],
   "requiredTech": "Optics",
   "ru": "Маяк",
   "notes": [
    "Должен быть рядом с клеткой Побережье",
    "+1 пищи от клеток Океан в этом городе",
    "+1 пищи от клеток Побережье в этом городе",
    "+1 пищи от клеток Рыба в этом городе"
   ]
  },
  "The Great Lighthouse": {
   "name": "The Great Lighthouse",
   "cost": 185,
   "culture": 1,
   "greatPersonPoints": {
    "Great Merchant": 1
   },
   "isWonder": true,
   "uniques": [
    "Must be next to [Coast]",
    "[+1] Movement <for [{Military} {Water}] units>",
    "[+1] Sight <for [{Military} {Water}] units>",
    "Gain a free [Lighthouse] [in this city]"
   ],
   "requiredTech": "Optics",
   "ru": "Фаросский маяк",
   "notes": [
    "Должен быть рядом с клеткой Побережье",
    "+1 к передвижению · для юнитов: {Military} {Water}",
    "+1 к радиусу обзора · для юнитов: {Military} {Water}",
    "Появляется бесплатная постройка Маяк в этом городе"
   ]
  },
  "Stable": {
   "name": "Stable",
   "maintenance": 1,
   "requiredNearbyImprovedResources": [
    "Horses",
    "Sheep",
    "Cattle"
   ],
   "hurryCostModifier": 25,
   "uniques": [
    "[+15]% Production when constructing [Mounted] units [in this city]",
    "[+1 Production] from [Cattle] tiles [in this city]",
    "[+1 Production] from [Horses] tiles [in this city]",
    "[+1 Production] from [Sheep] tiles [in this city]"
   ],
   "requiredTech": "Horseback Riding",
   "ru": "Конюшня",
   "cost": 100,
   "notes": [
    "+15% к производству при создании юнитов: Конница в этом городе",
    "+1 производства от клеток Скот в этом городе",
    "+1 производства от клеток Лошади в этом городе",
    "+1 производства от клеток Овцы в этом городе"
   ]
  },
  "Circus Maximus": {
   "name": "Circus Maximus",
   "cost": 125,
   "happiness": 5,
   "culture": 1,
   "isNationalWonder": true,
   "uniques": [
    "Only available <if [Colosseum] is constructed in all [non-[Puppeted]] cities>",
    "Cost increases by [30] per owned city"
   ],
   "requiredTech": "Horseback Riding",
   "ru": "Большой цирк",
   "notes": [
    "Доступно только · если Арена построено во всех non-[Puppeted] городах",
    "Стоимость строительства увеличивается на 30 за каждый город под вашим контролем"
   ]
  },
  "Courthouse": {
   "name": "Courthouse",
   "maintenance": 4,
   "hurryCostModifier": 50,
   "uniques": [
    "Removes extra unhappiness from annexed cities",
    "Can only be built <in [Annexed] cities>"
   ],
   "requiredTech": "Mathematics",
   "ru": "Суд",
   "cost": 100,
   "notes": [
    "Убирает лишнее несчастье от аннексированных городов",
    "Можно построить только · в Аннексированный городах"
   ]
  },
  "Hanging Gardens": {
   "name": "Hanging Gardens",
   "greatPersonPoints": {
    "Great Artist": 1
   },
   "food": 6,
   "culture": 1,
   "isWonder": true,
   "requiredTech": "Mathematics",
   "uniques": [
    "Gain a free [Garden] [in this city]"
   ],
   "ru": "Висячие сады",
   "cost": 250,
   "notes": [
    "Появляется бесплатная постройка Сад в этом городе"
   ]
  },
  "Colosseum": {
   "name": "Colosseum",
   "maintenance": 1,
   "happiness": 2,
   "hurryCostModifier": 25,
   "requiredTech": "Construction",
   "ru": "Арена",
   "cost": 100
  },
  "Terracotta Army": {
   "name": "Terracotta Army",
   "culture": 6,
   "isWonder": true,
   "greatPersonPoints": {
    "Great Artist": 1
   },
   "requiredTech": "Construction",
   "ru": "Терракотовая армия",
   "cost": 250
  },
  "Temple": {
   "name": "Temple",
   "faith": 2,
   "requiredBuilding": "Shrine",
   "maintenance": 2,
   "hurryCostModifier": 25,
   "requiredTech": "Philosophy",
   "uniques": [
    "Only available <when religion is enabled>",
    "Destroyed when the city is captured"
   ],
   "ru": "Храм",
   "cost": 100,
   "notes": [
    "Доступно только · когда религия включена",
    "Уничтожается при захвате города"
   ]
  },
  "Burial Tomb": {
   "name": "Burial Tomb",
   "replaces": "Temple",
   "uniqueTo": "Egypt",
   "maintenance": 0,
   "uniques": [
    "[+100]% Gold given to enemy if city is captured <in this city>"
   ],
   "faith": 2,
   "happiness": 2,
   "requiredBuilding": "Shrine",
   "hurryCostModifier": 25,
   "requiredTech": "Philosophy",
   "ru": "Гробница",
   "cost": 100,
   "notes": [
    "+100% золота передаётся врагу при захвате города · в этом городе"
   ]
  },
  "Mud Pyramid Mosque": {
   "name": "Mud Pyramid Mosque",
   "replaces": "Temple",
   "uniqueTo": "Songhai",
   "maintenance": 0,
   "hurryCostModifier": 25,
   "culture": 2,
   "faith": 2,
   "requiredBuilding": "Shrine",
   "requiredTech": "Philosophy",
   "ru": "Глиняная мечеть",
   "cost": 100
  },
  "National College": {
   "name": "National College",
   "cost": 125,
   "science": 3,
   "culture": 1,
   "isNationalWonder": true,
   "percentStatBonus": {
    "science": 50
   },
   "uniques": [
    "Only available <if [Library] is constructed in all [non-[Puppeted]] cities>",
    "Cost increases by [30] per owned city"
   ],
   "requiredTech": "Philosophy",
   "ru": "Национальный колледж",
   "notes": [
    "Доступно только · если Библиотека построено во всех non-[Puppeted] городах",
    "Стоимость строительства увеличивается на 30 за каждый город под вашим контролем"
   ]
  },
  "The Oracle": {
   "name": "The Oracle",
   "culture": 3,
   "greatPersonPoints": {
    "Great Scientist": 1
   },
   "isWonder": true,
   "uniques": [
    "Free Social Policy"
   ],
   "requiredTech": "Philosophy",
   "ru": "Оракул",
   "cost": 250,
   "notes": [
    "Бесплатный общественный институт"
   ]
  },
  "Amphitheater": {
   "name": "Amphitheater",
   "culture": 3,
   "specialistSlots": {
    "Artist": 1
   },
   "requiredBuilding": "Monument",
   "maintenance": 2,
   "hurryCostModifier": 25,
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "requiredTech": "Drama and Poetry",
   "ru": "Амфитеатр",
   "cost": 100,
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "National Epic": {
   "name": "National Epic",
   "cost": 125,
   "culture": 1,
   "isNationalWonder": true,
   "uniques": [
    "Only available <if [Monument] is constructed in all [non-[Puppeted]] cities>",
    "[+25]% Great Person generation [in this city]",
    "Cost increases by [30] per owned city"
   ],
   "requiredTech": "Drama and Poetry",
   "ru": "Национальный эпос",
   "notes": [
    "Доступно только · если Монумент построено во всех non-[Puppeted] городах",
    "+25% к скорости появления Великих людей в этом городе",
    "Стоимость строительства увеличивается на 30 за каждый город под вашим контролем"
   ]
  },
  "Market": {
   "name": "Market",
   "gold": 2,
   "specialistSlots": {
    "Merchant": 1
   },
   "hurryCostModifier": 25,
   "percentStatBonus": {
    "gold": 25
   },
   "requiredTech": "Currency",
   "ru": "Рынок",
   "cost": 100
  },
  "Bazaar": {
   "name": "Bazaar",
   "replaces": "Market",
   "uniqueTo": "Arabia",
   "gold": 2,
   "specialistSlots": {
    "Merchant": 1
   },
   "hurryCostModifier": 25,
   "percentStatBonus": {
    "gold": 25
   },
   "uniques": [
    "Provides 1 extra copy of each improved luxury resource near this City",
    "[+2 Gold] from [Oil] tiles [in this city]",
    "[+2 Gold] from [Oasis] tiles [in this city]"
   ],
   "requiredTech": "Currency",
   "ru": "Базар",
   "cost": 100,
   "notes": [
    "Даёт 1 дополнительную единицу каждого редкого ресурса, что улучшен в этом городе",
    "+2 золота от клеток Нефть в этом городе",
    "+2 золота от клеток Оазис в этом городе"
   ]
  },
  "Mint": {
   "name": "Mint",
   "maintenance": 0,
   "requiredNearbyImprovedResources": [
    "Gold Ore",
    "Silver"
   ],
   "hurryCostModifier": 25,
   "uniques": [
    "[+2 Gold] from [Gold Ore] tiles [in this city]",
    "[+2 Gold] from [Silver] tiles [in this city]"
   ],
   "requiredTech": "Currency",
   "ru": "Монетный двор",
   "cost": 100,
   "notes": [
    "+2 золота от клеток Золотая руда в этом городе",
    "+2 золота от клеток Серебро в этом городе"
   ]
  },
  "Petra": {
   "name": "Petra",
   "culture": 1,
   "isWonder": true,
   "greatPersonPoints": {
    "Great Engineer": 1
   },
   "uniques": [
    "Must be next to [Desert]",
    "[+1 Food, +1 Production, +1 Gold] from [Desert] tiles without [Flood plains] [in this city]",
    "Gain a free [Amphitheater] [in this city]",
    "[+6 Culture] [in this city] <after discovering [Archaeology]>"
   ],
   "requiredTech": "Currency",
   "ru": "Петра",
   "cost": 250,
   "notes": [
    "Должен быть рядом с клеткой Пустыня",
    "+1 пищи, +1 производства, +1 золота от клеток Пустыня, не имеющих Пойма в этом городе",
    "Появляется бесплатная постройка Амфитеатр в этом городе",
    "+6 культуры в этом городе · после исследования: Археология"
   ]
  },
  "Aqueduct": {
   "name": "Aqueduct",
   "maintenance": 1,
   "hurryCostModifier": 0,
   "uniques": [
    "[40]% Food is carried over after population increases [in this city]"
   ],
   "requiredTech": "Engineering",
   "ru": "Акведук",
   "cost": 100,
   "notes": [
    "Сберегает 40% еды при появлении нового жителя в этом городе"
   ]
  },
  "Great Wall": {
   "name": "Great Wall",
   "culture": 3,
   "greatPersonPoints": {
    "Great Engineer": 1
   },
   "isWonder": true,
   "uniques": [
    "Enemy [Land] units must spend [1] extra movement points when inside your territory <before discovering [Dynamite]> <Suppress warning [*contains a conditional on a unit movement unique*]>",
    "Gain a free [Walls] [in this city]"
   ],
   "requiredTech": "Engineering",
   "ru": "Великая стена",
   "cost": 250,
   "notes": [
    "Появляется бесплатная постройка Стены в этом городе"
   ]
  },
  "Heroic Epic": {
   "name": "Heroic Epic",
   "cost": 125,
   "culture": 1,
   "isNationalWonder": true,
   "uniques": [
    "Only available <if [Barracks] is constructed in all [non-[Puppeted]] cities>",
    "All newly-trained [non-[Air]] units [in this city] receive the [Morale] promotion",
    "Cost increases by [30] per owned city"
   ],
   "requiredTech": "Iron Working",
   "ru": "Героический эпос",
   "notes": [
    "Доступно только · если Казармы построено во всех non-[Puppeted] городах",
    "Все non-[Air] юниты после прохождения обучения в этом городе получают повышение Мораль",
    "Стоимость строительства увеличивается на 30 за каждый город под вашим контролем"
   ]
  },
  "Colossus": {
   "name": "Colossus",
   "cost": 185,
   "culture": 1,
   "gold": 5,
   "greatPersonPoints": {
    "Great Merchant": 1
   },
   "isWonder": true,
   "uniques": [
    "Must be next to [Coast]",
    "[+1 Gold] from [Water] tiles [in this city]"
   ],
   "requiredTech": "Iron Working",
   "ru": "Колосс",
   "notes": [
    "Должен быть рядом с клеткой Побережье",
    "+1 золота от клеток Морские в этом городе"
   ]
  },
  "Garden": {
   "name": "Garden",
   "uniques": [
    "[+25]% Great Person generation [in this city]",
    "Must be next to [Fresh water]"
   ],
   "hurryCostModifier": 25,
   "maintenance": 1,
   "requiredTech": "Theology",
   "ru": "Сад",
   "cost": 120,
   "notes": [
    "+25% к скорости появления Великих людей в этом городе",
    "Должен быть рядом с клеткой Пресная вода"
   ]
  },
  "Hagia Sophia": {
   "name": "Hagia Sophia",
   "faith": 3,
   "greatPersonPoints": {
    "Great Artist": 1
   },
   "isWonder": true,
   "uniques": [
    "Gain a free [Temple] [in this city]",
    "Free [Great Prophet] appears",
    "Only available <when religion is enabled>"
   ],
   "requiredTech": "Theology",
   "ru": "Собор Святой Софии",
   "cost": 300,
   "notes": [
    "Появляется бесплатная постройка Храм в этом городе",
    "Появляется бесплатный юнит: Великий пророк",
    "Доступно только · когда религия включена"
   ]
  },
  "Great Mosque of Djenne": {
   "name": "Great Mosque of Djenne",
   "culture": 1,
   "faith": 3,
   "greatPersonPoints": {
    "Great Engineer": 1
   },
   "isWonder": true,
   "uniques": [
    "Gain a free [Mosque] [in this city]",
    "Only available <when religion is enabled>",
    "All newly-trained [Missionary] units [in this city] receive the [Devout] promotion",
    "All newly-trained [Great Prophet] units [in this city] receive the [Devout] promotion"
   ],
   "requiredTech": "Theology",
   "ru": "Великая мечеть Дженне",
   "cost": 300,
   "notes": [
    "Появляется бесплатная постройка Мечеть в этом городе",
    "Доступно только · когда религия включена",
    "Все Миссионер юниты после прохождения обучения в этом городе получают повышение Набожный",
    "Все Великий пророк юниты после прохождения обучения в этом городе получают повышение Набожный"
   ]
  },
  "Grand Temple": {
   "name": "Grand Temple",
   "cost": 125,
   "culture": 1,
   "faith": 8,
   "uniques": [
    "Only available <if [Temple] is constructed in all [non-[Puppeted]] cities>",
    "Cost increases by [30] per owned city",
    "[+100]% Natural religion spread [in this city]",
    "Only available <when religion is enabled>",
    "Can only be built <in [Holy] cities>"
   ],
   "requiredTech": "Theology",
   "isNationalWonder": true,
   "ru": "Великий храм",
   "notes": [
    "Доступно только · если Храм построено во всех non-[Puppeted] городах",
    "Стоимость строительства увеличивается на 30 за каждый город под вашим контролем",
    "+100% к естественному распространению религии в этом городе",
    "Доступно только · когда религия включена",
    "Можно построить только · в Священный городах"
   ]
  },
  "Chichen Itza": {
   "name": "Chichen Itza",
   "culture": 1,
   "happiness": 4,
   "greatPersonPoints": {
    "Great Engineer": 1
   },
   "isWonder": true,
   "uniques": [
    "[+50]% Golden Age length"
   ],
   "requiredTech": "Civil Service",
   "ru": "Чичен-Ица",
   "cost": 300,
   "notes": [
    "+50% к продолжительности золотого века"
   ]
  },
  "National Treasury": {
   "name": "National Treasury",
   "cost": 125,
   "gold": 8,
   "culture": 1,
   "isNationalWonder": true,
   "uniques": [
    "Only available <if [Market] is constructed in all [non-[Puppeted]] cities>",
    "Cost increases by [30] per owned city"
   ],
   "requiredTech": "Guilds",
   "ru": "Национальная казна",
   "notes": [
    "Доступно только · если Рынок построено во всех non-[Puppeted] городах",
    "Стоимость строительства увеличивается на 30 за каждый город под вашим контролем"
   ]
  },
  "Machu Picchu": {
   "name": "Machu Picchu",
   "gold": 5,
   "faith": 2,
   "greatPersonPoints": {
    "Great Merchant": 1
   },
   "isWonder": true,
   "uniques": [
    "[+25]% [Gold] from Trade Routes",
    "Must have an owned [{non-[Natural Wonder]} {Mountain}] within [2] tiles"
   ],
   "requiredTech": "Guilds",
   "ru": "Мачу-Пикчу",
   "cost": 300,
   "notes": [
    "+25% Золото от торговых путей",
    "Городу должна принадлежать клетка {non-[Natural Wonder]} {Mountain} в радиусе 2 клеток"
   ]
  },
  "Workshop": {
   "name": "Workshop",
   "maintenance": 2,
   "production": 2,
   "specialistSlots": {
    "Engineer": 1
   },
   "hurryCostModifier": 25,
   "percentStatBonus": {
    "production": 10
   },
   "requiredTech": "Metal Casting",
   "ru": "Мастерская",
   "cost": 120
  },
  "Longhouse": {
   "name": "Longhouse",
   "replaces": "Workshop",
   "uniqueTo": "Iroquois",
   "cost": 100,
   "maintenance": 2,
   "production": 2,
   "specialistSlots": {
    "Engineer": 1
   },
   "hurryCostModifier": 25,
   "uniques": [
    "[+1 Production] from [Forest] tiles [in this city]"
   ],
   "requiredTech": "Metal Casting",
   "ru": "Длинный дом",
   "notes": [
    "+1 производства от клеток Лес в этом городе"
   ]
  },
  "Forge": {
   "name": "Forge",
   "maintenance": 1,
   "hurryCostModifier": 25,
   "requiredNearbyImprovedResources": [
    "Iron"
   ],
   "requiredTech": "Metal Casting",
   "uniques": [
    "[+15]% Production when constructing [Land] units [in this city]",
    "[+1 Production] from [Iron] tiles [in this city]"
   ],
   "ru": "Кузница",
   "cost": 120,
   "notes": [
    "+15% к производству при создании юнитов: Наземные в этом городе",
    "+1 производства от клеток Железо в этом городе"
   ]
  },
  "Harbor": {
   "name": "Harbor",
   "cost": 120,
   "maintenance": 3,
   "hurryCostModifier": 25,
   "uniques": [
    "[+1 Production] from [Water resource] tiles [in this city]",
    "Connects trade routes over water",
    "Must be next to [Coast]"
   ],
   "requiredTech": "Compass",
   "ru": "Гавань",
   "notes": [
    "+1 производства от клеток Морской ресурс в этом городе",
    "Создает морские торговые пути",
    "Должен быть рядом с клеткой Побережье"
   ]
  },
  "University": {
   "name": "University",
   "maintenance": 2,
   "hurryCostModifier": 15,
   "percentStatBonus": {
    "science": 33
   },
   "specialistSlots": {
    "Scientist": 2
   },
   "requiredBuilding": "Library",
   "uniques": [
    "[+2 Science] from [Jungle] tiles [in this city]"
   ],
   "requiredTech": "Education",
   "ru": "Университет",
   "cost": 160,
   "notes": [
    "+2 науки от клеток Джунгли в этом городе"
   ]
  },
  "Wat": {
   "name": "Wat",
   "replaces": "University",
   "uniqueTo": "Siam",
   "maintenance": 2,
   "hurryCostModifier": 15,
   "percentStatBonus": {
    "science": 33
   },
   "specialistSlots": {
    "Scientist": 2
   },
   "culture": 3,
   "requiredBuilding": "Library",
   "uniques": [
    "[+2 Science] from [Jungle] tiles [in this city]"
   ],
   "requiredTech": "Education",
   "ru": "Ват",
   "cost": 160,
   "notes": [
    "+2 науки от клеток Джунгли в этом городе"
   ]
  },
  "Oxford University": {
   "name": "Oxford University",
   "cost": 125,
   "science": 3,
   "culture": 1,
   "isNationalWonder": true,
   "uniques": [
    "Only available <if [University] is constructed in all [non-[Puppeted]] cities>",
    "Free Technology",
    "Cost increases by [30] per owned city"
   ],
   "requiredTech": "Education",
   "ru": "Оксфордский университет",
   "notes": [
    "Доступно только · если Университет построено во всех non-[Puppeted] городах",
    "Бесплатная технология",
    "Стоимость строительства увеличивается на 30 за каждый город под вашим контролем"
   ]
  },
  "Angkor Wat": {
   "name": "Angkor Wat",
   "culture": 1,
   "greatPersonPoints": {
    "Great Engineer": 1
   },
   "isWonder": true,
   "uniques": [
    "[-25]% Culture cost of natural border growth [in all cities]",
    "[-25]% Gold cost of acquiring tiles [in all cities]"
   ],
   "requiredTech": "Education",
   "ru": "Ангкор-Ват",
   "cost": 400,
   "notes": [
    "-25% к затратам культуры на естественное расширение границ во всех городах",
    "-25% к затратам золота на приобретение клеток во всех городах"
   ]
  },
  "Castle": {
   "name": "Castle",
   "cityStrength": 7,
   "cityHealth": 25,
   "hurryCostModifier": 25,
   "requiredBuilding": "Walls",
   "requiredTech": "Chivalry",
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Замок",
   "cost": 160,
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "Mughal Fort": {
   "name": "Mughal Fort",
   "cost": 150,
   "replaces": "Castle",
   "uniqueTo": "India",
   "cityStrength": 7,
   "cityHealth": 25,
   "culture": 2,
   "hurryCostModifier": 25,
   "requiredBuilding": "Walls",
   "uniques": [
    "[+1 Gold] [in this city] <after discovering [Flight]>",
    "Destroyed when the city is captured"
   ],
   "requiredTech": "Chivalry",
   "ru": "Красный форт",
   "notes": [
    "+1 золота в этом городе · после исследования: Авиация",
    "Уничтожается при захвате города"
   ]
  },
  "Alhambra": {
   "name": "Alhambra",
   "culture": 1,
   "greatPersonPoints": {
    "Great Artist": 1
   },
   "isWonder": true,
   "percentStatBonus": {
    "culture": 20
   },
   "uniques": [
    "All newly-trained [relevant] units [in this city] receive the [Drill I] promotion",
    "Gain a free [Castle] [in this city]"
   ],
   "requiredTech": "Chivalry",
   "ru": "Альгамбра",
   "cost": 400,
   "notes": [
    "Все релевантный юниты после прохождения обучения в этом городе получают повышение Муштра I",
    "Появляется бесплатная постройка Замок в этом городе"
   ]
  },
  "Ironworks": {
   "name": "Ironworks",
   "cost": 125,
   "production": 8,
   "culture": 1,
   "isNationalWonder": true,
   "uniques": [
    "Only available <if [Workshop] is constructed in all [non-[Puppeted]] cities>",
    "Cost increases by [30] per owned city"
   ],
   "requiredTech": "Machinery",
   "ru": "Металлургический завод",
   "notes": [
    "Доступно только · если Мастерская построено во всех non-[Puppeted] городах",
    "Стоимость строительства увеличивается на 30 за каждый город под вашим контролем"
   ]
  },
  "Notre Dame": {
   "name": "Notre Dame",
   "faith": 4,
   "happiness": 10,
   "greatPersonPoints": {
    "Great Merchant": 1
   },
   "isWonder": true,
   "requiredTech": "Physics",
   "ru": "Нотр-Дам",
   "cost": 400
  },
  "Armory": {
   "name": "Armory",
   "hurryCostModifier": 25,
   "maintenance": 1,
   "requiredBuilding": "Barracks",
   "uniques": [
    "New [Military] units start with [15] XP [in this city]",
    "Destroyed when the city is captured"
   ],
   "requiredTech": "Steel",
   "ru": "Оружейная",
   "cost": 160,
   "notes": [
    "Новые Военный юниты начинают с 15 ОО в этом городе",
    "Уничтожается при захвате города"
   ]
  },
  "Observatory": {
   "name": "Observatory",
   "maintenance": 0,
   "hurryCostModifier": 15,
   "percentStatBonus": {
    "science": 50
   },
   "requiredBuilding": "Library",
   "uniques": [
    "Must be next to [Mountain]"
   ],
   "requiredTech": "Astronomy",
   "ru": "Обсерватория",
   "cost": 200,
   "notes": [
    "Должен быть рядом с клеткой Гора"
   ]
  },
  "Opera House": {
   "name": "Opera House",
   "culture": 4,
   "specialistSlots": {
    "Artist": 1
   },
   "hurryCostModifier": 10,
   "requiredBuilding": "Amphitheater",
   "maintenance": 2,
   "requiredTech": "Acoustics",
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Оперный театр",
   "cost": 200,
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "Ceilidh Hall": {
   "name": "Ceilidh Hall",
   "replaces": "Opera House",
   "uniqueTo": "Celts",
   "culture": 4,
   "happiness": 3,
   "specialistSlots": {
    "Artist": 1
   },
   "hurryCostModifier": 10,
   "requiredBuilding": "Amphitheater",
   "maintenance": 2,
   "requiredTech": "Acoustics",
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Зал для танцев кейли",
   "cost": 200,
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "Sistine Chapel": {
   "name": "Sistine Chapel",
   "culture": 1,
   "isWonder": true,
   "greatPersonPoints": {
    "Great Artist": 2
   },
   "uniques": [
    "[+25]% [Culture] [in all cities]"
   ],
   "requiredTech": "Acoustics",
   "ru": "Сикстинская капелла",
   "cost": 500,
   "notes": [
    "+25% Культура во всех городах"
   ]
  },
  "Bank": {
   "name": "Bank",
   "gold": 2,
   "specialistSlots": {
    "Merchant": 1
   },
   "hurryCostModifier": 15,
   "percentStatBonus": {
    "gold": 25
   },
   "requiredBuilding": "Market",
   "requiredTech": "Banking",
   "ru": "Банк",
   "cost": 200
  },
  "Satrap's Court": {
   "name": "Satrap's Court",
   "replaces": "Bank",
   "uniqueTo": "Persia",
   "gold": 2,
   "specialistSlots": {
    "Merchant": 1
   },
   "happiness": 2,
   "hurryCostModifier": 15,
   "percentStatBonus": {
    "gold": 25
   },
   "requiredBuilding": "Market",
   "requiredTech": "Banking",
   "ru": "Двор сатрапа",
   "cost": 200
  },
  "Constabulary": {
   "name": "Constabulary",
   "cost": 160,
   "maintenance": 1,
   "hurryCostModifier": 10,
   "uniques": [
    "Only available <when espionage is enabled>",
    "[-25]% enemy spy effectiveness [in this city]"
   ],
   "requiredTech": "Banking",
   "ru": "Жандармерия",
   "notes": [
    "Доступно только · когда шпионаж включен",
    "-25% эффективности вражеского шпиона в этом городе"
   ]
  },
  "Forbidden Palace": {
   "name": "Forbidden Palace",
   "culture": 1,
   "isWonder": true,
   "greatPersonPoints": {
    "Great Artist": 1
   },
   "uniques": [
    "[-10]% Unhappiness from [Population] [in all non-occupied cities]"
   ],
   "requiredTech": "Banking",
   "ru": "Запретный город",
   "cost": 500,
   "notes": [
    "-10% к недовольству от Население во всех неоккупированных городах"
   ]
  },
  "Theatre": {
   "name": "Theatre",
   "happiness": 3,
   "hurryCostModifier": 10,
   "maintenance": 2,
   "requiredBuilding": "Colosseum",
   "requiredTech": "Printing Press",
   "ru": "Театр",
   "cost": 200
  },
  "Leaning Tower of Pisa": {
   "name": "Leaning Tower of Pisa",
   "culture": 1,
   "isWonder": true,
   "greatPersonPoints": {
    "Great Artist": 1
   },
   "uniques": [
    "[+25]% Great Person generation [in all cities]",
    "Free Great Person"
   ],
   "requiredTech": "Printing Press",
   "ru": "Пизанская башня",
   "cost": 500,
   "notes": [
    "+25% к скорости появления Великих людей во всех городах",
    "Бесплатный Великий человек"
   ]
  },
  "Himeji Castle": {
   "name": "Himeji Castle",
   "culture": 3,
   "isWonder": true,
   "greatPersonPoints": {
    "Great Engineer": 2
   },
   "uniques": [
    "[+15]% Strength <for [All] units> <when fighting in [Friendly Land] tiles>",
    "Gain a free [Castle] [in this city]"
   ],
   "requiredTech": "Gunpowder",
   "ru": "Замок Химэдзи",
   "cost": 500,
   "notes": [
    "+15% к боевой мощи · для юнитов: Все · когда сражается на клетках Дружественная территория",
    "Появляется бесплатная постройка Замок в этом городе"
   ]
  },
  "Seaport": {
   "name": "Seaport",
   "hurryCostModifier": 25,
   "maintenance": 2,
   "requiredBuilding": "Harbor",
   "uniques": [
    "[+1 Production, +1 Gold] from [Water resource] tiles [in this city]",
    "Must be next to [Coast]",
    "[+15]% Production when constructing [Water] units [in this city]"
   ],
   "requiredTech": "Navigation",
   "ru": "Морской порт",
   "cost": 250,
   "notes": [
    "+1 производства, +1 золота от клеток Морской ресурс в этом городе",
    "Должен быть рядом с клеткой Побережье",
    "+15% к производству при создании юнитов: Морские в этом городе"
   ]
  },
  "Hermitage": {
   "name": "Hermitage",
   "cost": 125,
   "percentStatBonus": {
    "culture": 50
   },
   "culture": 5,
   "isNationalWonder": true,
   "uniques": [
    "Only available <if [Opera House] is constructed in all [non-[Puppeted]] cities>",
    "Cost increases by [30] per owned city"
   ],
   "requiredTech": "Architecture",
   "ru": "Эрмитаж",
   "notes": [
    "Доступно только · если Оперный театр построено во всех non-[Puppeted] городах",
    "Стоимость строительства увеличивается на 30 за каждый город под вашим контролем"
   ]
  },
  "Taj Mahal": {
   "name": "Taj Mahal",
   "culture": 1,
   "happiness": 4,
   "greatPersonPoints": {
    "Great Artist": 2
   },
   "isWonder": true,
   "uniques": [
    "Empire enters golden age"
   ],
   "requiredTech": "Architecture",
   "ru": "Тадж-Махал",
   "cost": 625,
   "notes": [
    "Империя вступает в золотой век"
   ]
  },
  "Porcelain Tower": {
   "name": "Porcelain Tower",
   "culture": 1,
   "greatPersonPoints": {
    "Great Scientist": 2
   },
   "isWonder": true,
   "uniques": [
    "Free [Great Scientist] appears",
    "Science gained from research agreements [+50]%"
   ],
   "requiredTech": "Architecture",
   "ru": "Фарфоровая пагода",
   "cost": 625,
   "notes": [
    "Появляется бесплатный юнит: Великий учёный",
    "+50% к науки от договора об исследовании"
   ]
  },
  "Windmill": {
   "name": "Windmill",
   "production": 2,
   "specialistSlots": {
    "Engineer": 1
   },
   "hurryCostModifier": 25,
   "maintenance": 2,
   "uniques": [
    "Must not be on [Hill]",
    "[+10]% Production when constructing [All] buildings [in this city]"
   ],
   "requiredTech": "Economics",
   "ru": "Ветряная мельница",
   "cost": 250,
   "notes": [
    "Не должен находиться на клетке Холм",
    "+10% к производству при создании построек: Все в этом городе"
   ]
  },
  "Coffee House": {
   "name": "Coffee House",
   "replaces": "Windmill",
   "uniqueTo": "Austria",
   "production": 2,
   "percentStatBonus": {
    "production": 5
   },
   "specialistSlots": {
    "Engineer": 1
   },
   "hurryCostModifier": 25,
   "maintenance": 2,
   "uniques": [
    "[+25]% Great Person generation [in this city]"
   ],
   "requiredTech": "Economics",
   "ru": "Кофейня",
   "cost": 250,
   "notes": [
    "+25% к скорости появления Великих людей в этом городе"
   ]
  },
  "Arsenal": {
   "name": "Arsenal",
   "cost": 300,
   "cityStrength": 9,
   "cityHealth": 25,
   "hurryCostModifier": 25,
   "requiredBuilding": "Castle",
   "requiredTech": "Metallurgy",
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Арсенал",
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "Kremlin": {
   "name": "Kremlin",
   "culture": 3,
   "cityStrength": 12,
   "greatPersonPoints": {
    "Great Scientist": 1
   },
   "isWonder": true,
   "uniques": [
    "[+25]% City Strength from defensive buildings"
   ],
   "requiredTech": "Metallurgy",
   "ru": "Кремль",
   "cost": 625,
   "notes": [
    "+25% к мощи города от защитных сооружений"
   ]
  },
  "Museum": {
   "name": "Museum",
   "culture": 5,
   "specialistSlots": {
    "Artist": 2
   },
   "requiredBuilding": "Opera House",
   "maintenance": 3,
   "hurryCostModifier": 0,
   "requiredTech": "Archaeology",
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Музей",
   "cost": 300,
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "The Louvre": {
   "name": "The Louvre",
   "culture": 4,
   "greatPersonPoints": {
    "Great Artist": 2
   },
   "isWonder": true,
   "uniques": [
    "[2] free [Great Artist] units appear"
   ],
   "requiredTech": "Archaeology",
   "ru": "Лувр",
   "cost": 750,
   "notes": [
    "Появляются 2 бесплатных юнитов: Великий художник"
   ]
  },
  "Public School": {
   "name": "Public School",
   "science": 3,
   "specialistSlots": {
    "Scientist": 1
   },
   "requiredBuilding": "University",
   "maintenance": 3,
   "hurryCostModifier": 0,
   "uniques": [
    "[+1 Science] per [2] population [in this city]"
   ],
   "requiredTech": "Scientific Theory",
   "ru": "Школа",
   "cost": 300,
   "notes": [
    "+1 науки за каждые 2 населения в этом городе"
   ]
  },
  "Factory": {
   "name": "Factory",
   "cost": 360,
   "production": 4,
   "percentStatBonus": {
    "production": 10
   },
   "specialistSlots": {
    "Engineer": 2
   },
   "requiredBuilding": "Workshop",
   "maintenance": 3,
   "hurryCostModifier": 0,
   "requiredResource": "Coal",
   "requiredTech": "Industrialization",
   "ru": "Фабрика"
  },
  "Big Ben": {
   "name": "Big Ben",
   "culture": 1,
   "gold": 4,
   "greatPersonPoints": {
    "Great Merchant": 2
   },
   "isWonder": true,
   "uniques": [
    "[Gold] cost of purchasing items in cities [-15]%"
   ],
   "requiredTech": "Industrialization",
   "ru": "Биг-Бен",
   "cost": 750,
   "notes": [
    "-15% к стоимости покупок в городах за Золото"
   ]
  },
  "Military Academy": {
   "name": "Military Academy",
   "hurryCostModifier": 0,
   "maintenance": 1,
   "requiredBuilding": "Armory",
   "uniques": [
    "New [Military] units start with [15] XP [in this city]",
    "Destroyed when the city is captured"
   ],
   "requiredTech": "Military Science",
   "ru": "Военная академия",
   "cost": 300,
   "notes": [
    "Новые Военный юниты начинают с 15 ОО в этом городе",
    "Уничтожается при захвате города"
   ]
  },
  "Brandenburg Gate": {
   "name": "Brandenburg Gate",
   "culture": 3,
   "greatPersonPoints": {
    "Great Scientist": 2
   },
   "isWonder": true,
   "uniques": [
    "Free [Great General] appears",
    "New [Military] units start with [15] XP [in this city]"
   ],
   "requiredTech": "Military Science",
   "ru": "Бранденбургские ворота",
   "cost": 750,
   "notes": [
    "Появляется бесплатный юнит: Великий полководец",
    "Новые Военный юниты начинают с 15 ОО в этом городе"
   ]
  },
  "Hospital": {
   "name": "Hospital",
   "food": 5,
   "requiredBuilding": "Aqueduct",
   "maintenance": 2,
   "hurryCostModifier": 0,
   "requiredTech": "Biology",
   "ru": "Больница",
   "cost": 360
  },
  "Stock Exchange": {
   "name": "Stock Exchange",
   "gold": 3,
   "percentStatBonus": {
    "gold": 33
   },
   "specialistSlots": {
    "Merchant": 2
   },
   "hurryCostModifier": 15,
   "requiredBuilding": "Bank",
   "requiredTech": "Electricity",
   "ru": "Биржа",
   "cost": 360
  },
  "Hydro Plant": {
   "name": "Hydro Plant",
   "requiredResource": "Aluminum",
   "hurryCostModifier": 0,
   "maintenance": 3,
   "uniques": [
    "Must be on [River]",
    "[+1 Production] from [River] tiles [in this city]"
   ],
   "requiredTech": "Electricity",
   "ru": "ГЭС",
   "cost": 360,
   "notes": [
    "Должен находиться на клетке Река",
    "+1 производства от клеток Река в этом городе"
   ]
  },
  "Police Station": {
   "name": "Police Station",
   "cost": 300,
   "maintenance": 1,
   "hurryCostModifier": 10,
   "uniques": [
    "Only available <when espionage is enabled>",
    "[-25]% enemy spy effectiveness [in this city]"
   ],
   "requiredBuilding": "Constabulary",
   "requiredTech": "Electricity",
   "ru": "Полицейский участок",
   "notes": [
    "Доступно только · когда шпионаж включен",
    "-25% эффективности вражеского шпиона в этом городе"
   ]
  },
  "Stadium": {
   "name": "Stadium",
   "happiness": 4,
   "requiredBuilding": "Theatre",
   "maintenance": 2,
   "requiredTech": "Refrigeration",
   "ru": "Стадион",
   "cost": 500
  },
  "Broadcast Tower": {
   "name": "Broadcast Tower",
   "culture": 3,
   "percentStatBonus": {
    "culture": 33
   },
   "requiredBuilding": "Museum",
   "maintenance": 3,
   "requiredTech": "Radio",
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Радиовышка",
   "cost": 500,
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "Eiffel Tower": {
   "name": "Eiffel Tower",
   "culture": 1,
   "happiness": 5,
   "greatPersonPoints": {
    "Great Merchant": 2
   },
   "isWonder": true,
   "uniques": [
    "[+1 Happiness] per [2] social policies adopted"
   ],
   "requiredTech": "Radio",
   "ru": "Эйфелева башня",
   "cost": 1060,
   "notes": [
    "+1 счастья за 2 принятых общественных институтов"
   ]
  },
  "National Intelligence Agency": {
   "name": "National Intelligence Agency",
   "cost": 120,
   "culture": 1,
   "isNationalWonder": true,
   "uniques": [
    "Only available <when espionage is enabled>",
    "New spies start with [1] level(s)",
    "Promotes all spies [1] time(s)",
    "Gain an extra spy",
    "[-15]% enemy spy effectiveness [in this city]",
    "Only available <if [Police Station] is constructed in all [non-[Puppeted]] cities>",
    "Cost increases by [30] per owned city"
   ],
   "requiredTech": "Radio",
   "ru": "Национальное разведывательное управление",
   "notes": [
    "Доступно только · когда шпионаж включен",
    "Новые шпионы начинают с уровня 1",
    "Повышает всех шпионов 1 раз(а)",
    "Получите дополнительного шпиона",
    "-15% эффективности вражеского шпиона в этом городе",
    "Доступно только · если Полицейский участок построено во всех non-[Puppeted] городах",
    "Стоимость строительства увеличивается на 30 за каждый город под вашим контролем"
   ]
  },
  "Military Base": {
   "name": "Military Base",
   "cityStrength": 12,
   "cityHealth": 25,
   "hurryCostModifier": 25,
   "requiredBuilding": "Arsenal",
   "requiredTech": "Replaceable Parts",
   "uniques": [
    "Destroyed when the city is captured"
   ],
   "ru": "Военная база",
   "cost": 500,
   "notes": [
    "Уничтожается при захвате города"
   ]
  },
  "Statue of Liberty": {
   "name": "Statue of Liberty",
   "culture": 1,
   "isWonder": true,
   "greatPersonPoints": {
    "Great Engineer": 2
   },
   "uniques": [
    "[+1 Production] from every specialist [in all cities]"
   ],
   "requiredTech": "Replaceable Parts",
   "ru": "Статуя Свободы",
   "cost": 1060,
   "notes": [
    "+1 производства от каждого специалиста во всех городах"
   ]
  },
  "Neuschwanstein": {
   "name": "Neuschwanstein",
   "happiness": 2,
   "culture": 4,
   "gold": 6,
   "greatPersonPoints": {
    "Great Merchant": 1
   },
   "isWonder": true,
   "uniques": [
    "[+1 Happiness, +2 Culture, +3 Gold] from every [Castle]",
    "Must have an owned [{non-[Natural Wonder]} {Mountain}] within [2] tiles"
   ],
   "requiredTech": "Railroads",
   "ru": "Замок Нойшванштайн",
   "cost": 1060,
   "notes": [
    "+1 счастья, +2 культуры, +3 золота от каждого: Замок",
    "Городу должна принадлежать клетка {non-[Natural Wonder]} {Mountain} в радиусе 2 клеток"
   ]
  },
  "Research Lab": {
   "name": "Research Lab",
   "science": 4,
   "percentStatBonus": {
    "science": 50
   },
   "specialistSlots": {
    "Scientist": 1
   },
   "requiredBuilding": "Public School",
   "maintenance": 3,
   "requiredTech": "Plastics",
   "ru": "Лаборатория",
   "cost": 500
  },
  "Cristo Redentor": {
   "name": "Cristo Redentor",
   "culture": 5,
   "isWonder": true,
   "greatPersonPoints": {
    "Great Artist": 2
   },
   "uniques": [
    "[-10]% Culture cost of adopting new Policies"
   ],
   "requiredTech": "Plastics",
   "ru": "Христос-Искупитель",
   "cost": 1250,
   "notes": [
    "-10% к затратам культуры на принятие новых общественных институтов"
   ]
  },
  "Medical Lab": {
   "name": "Medical Lab",
   "requiredBuilding": "Hospital",
   "maintenance": 3,
   "requiredTech": "Pharmaceuticals",
   "uniques": [
    "[25]% Food is carried over after population increases [in this city]"
   ],
   "ru": "Мед. лаборатория",
   "cost": 500,
   "notes": [
    "Сберегает 25% еды при появлении нового жителя в этом городе"
   ]
  },
  "Manhattan Project": {
   "name": "Manhattan Project",
   "cost": 750,
   "isNationalWonder": true,
   "uniques": [
    "Enables nuclear weapon",
    "Triggers a global alert upon completion",
    "Cannot be hurried"
   ],
   "requiredTech": "Atomic Theory",
   "ru": "Манхэттенский проект",
   "notes": [
    "Позволяет производить ядерное оружие",
    "Вызывает глобальное оповещение при завершении",
    "Нельзя ускорить"
   ]
  },
  "Pentagon": {
   "name": "Pentagon",
   "isWonder": true,
   "culture": 3,
   "greatPersonPoints": {
    "Great Engineer": 2
   },
   "uniques": [
    "[-33]% Gold cost of upgrading <for [Military] units>"
   ],
   "requiredTech": "Combined Arms",
   "ru": "Пентагон",
   "cost": 1250,
   "notes": [
    "-33% к затратам золота на модернизацию · для юнитов: Военный"
   ]
  },
  "Solar Plant": {
   "name": "Solar Plant",
   "production": 5,
   "percentStatBonus": {
    "production": 15
   },
   "requiredBuilding": "Factory",
   "maintenance": 3,
   "requiredTech": "Ecology",
   "uniques": [
    "Must be next to [Desert]",
    "Only available <in cities without a [Nuclear Plant]>"
   ],
   "ru": "Солнечная ЭС",
   "cost": 500,
   "notes": [
    "Должен быть рядом с клеткой Пустыня",
    "Доступно только · в городах, не имеющих АЭС"
   ]
  },
  "Recycling Center": {
   "name": "Recycling Center",
   "maintenance": 3,
   "requiredTech": "Ecology",
   "uniques": [
    "Provides [2] [Aluminum]",
    "Limited to [5] per Civilization"
   ],
   "ru": "Центр переработки отходов",
   "cost": 500,
   "notes": [
    "Предоставляет 2 Алюминий",
    "До 5 штук на цивилизацию"
   ]
  },
  "Sydney Opera House": {
   "name": "Sydney Opera House",
   "isWonder": true,
   "greatPersonPoints": {
    "Great Artist": 2
   },
   "percentStatBonus": {
    "culture": 50
   },
   "uniques": [
    "Free Social Policy",
    "Must be next to [Coast]"
   ],
   "requiredTech": "Ecology",
   "ru": "Сиднейский оперный театр",
   "cost": 1250,
   "notes": [
    "Бесплатный общественный институт",
    "Должен быть рядом с клеткой Побережье"
   ]
  },
  "Nuclear Plant": {
   "name": "Nuclear Plant",
   "production": 5,
   "percentStatBonus": {
    "production": 15
   },
   "requiredBuilding": "Factory",
   "maintenance": 3,
   "requiredResource": "Uranium",
   "requiredTech": "Nuclear Fission",
   "uniques": [
    "Only available <in cities without a [Solar Plant]>"
   ],
   "ru": "АЭС",
   "cost": 500,
   "notes": [
    "Доступно только · в городах, не имеющих Солнечная ЭС"
   ]
  },
  "Apollo Program": {
   "name": "Apollo Program",
   "cost": 750,
   "isNationalWonder": true,
   "uniques": [
    "Enables construction of Spaceship parts",
    "Triggers a global alert upon completion",
    "Only available <when [Scientific] Victory is enabled>",
    "Cannot be hurried"
   ],
   "requiredTech": "Rocketry",
   "ru": "Программа \"Аполлон\"",
   "notes": [
    "Позволяет строить части космического корабля",
    "Вызывает глобальное оповещение при завершении",
    "Доступно только · когда Научная Победа включена",
    "Нельзя ускорить"
   ]
  },
  "Great Firewall": {
   "name": "Great Firewall",
   "isWonder": true,
   "uniques": [
    "Only available <when espionage is enabled>",
    "[-99]% enemy spy effectiveness [in this city]",
    "[-25]% enemy spy effectiveness [in all cities]"
   ],
   "requiredTech": "Computers",
   "ru": "Великий Файрвол",
   "cost": 1250,
   "notes": [
    "Доступно только · когда шпионаж включен",
    "-99% эффективности вражеского шпиона в этом городе",
    "-25% эффективности вражеского шпиона во всех городах"
   ]
  },
  "CN Tower": {
   "name": "CN Tower",
   "isWonder": true,
   "greatPersonPoints": {
    "Great Merchant": 1
   },
   "uniques": [
    "[+1] population [in all cities]",
    "[+1 Happiness] [in all cities]",
    "Gain a free [Broadcast Tower] [in all cities]"
   ],
   "requiredTech": "Telecommunications",
   "ru": "Си-Эн Тауэр",
   "cost": 1250,
   "notes": [
    "+1 к населению во всех городах",
    "+1 счастья во всех городах",
    "Появляется бесплатная постройка Радиовышка во всех городах"
   ]
  },
  "Bomb Shelter": {
   "name": "Bomb Shelter",
   "cost": 300,
   "maintenance": 1,
   "requiredTech": "Telecommunications",
   "uniques": [
    "Population loss from nuclear attacks [-75]% [in this city]",
    "Damage to garrison from nuclear attacks [-75]% [in this city]",
    "Only available <when nuclear weapons are enabled> <hidden from users>"
   ],
   "ru": "Бомбоубежище",
   "notes": [
    "-75% к потере населения от ядерных атак в этом городе",
    "-75% к урону гарнизона от ядерных атак в этом городе",
    "Доступно только · когда ядерное оружие включено · спрятано от пользователей"
   ]
  },
  "Hubble Space Telescope": {
   "name": "Hubble Space Telescope",
   "isWonder": true,
   "greatPersonPoints": {
    "Great Scientist": 1
   },
   "uniques": [
    "[2] free [Great Scientist] units appear",
    "[+25]% Production when constructing [Spaceship part] units [in this city]",
    "Gain a free [Spaceship Factory] [in this city]"
   ],
   "requiredTech": "Satellites",
   "ru": "Телескоп Хаббл",
   "cost": 1250,
   "notes": [
    "Появляются 2 бесплатных юнитов: Великий учёный",
    "+25% к производству при создании юнитов: Часть космического корабля в этом городе",
    "Появляется бесплатная постройка Завод косм. кораблей в этом городе"
   ]
  },
  "Spaceship Factory": {
   "name": "Spaceship Factory",
   "production": 3,
   "maintenance": 3,
   "requiredResource": "Aluminum",
   "cost": 360,
   "requiredBuilding": "Factory",
   "uniques": [
    "[+50]% Production when constructing [Spaceship part] units [in this city]"
   ],
   "requiredTech": "Robotics",
   "ru": "Завод косм. кораблей",
   "notes": [
    "+50% к производству при создании юнитов: Часть космического корабля в этом городе"
   ]
  },
  "United Nations": {
   "name": "United Nations",
   "isWonder": true,
   "culture": 1,
   "greatPersonPoints": {
    "Great Merchant": 2
   },
   "requiredTech": "Globalization",
   "uniques": [
    "Triggers voting for the Diplomatic Victory",
    "Only available <when [Diplomatic] Victory is enabled>",
    "Triggers a global alert upon completion"
   ],
   "ru": "ООН",
   "cost": 1250,
   "notes": [
    "Начинает голосование за дипломатическую победу",
    "Доступно только · когда Дипломатическая Победа включена",
    "Вызывает глобальное оповещение при завершении"
   ]
  },
  "Utopia Project": {
   "name": "Utopia Project",
   "cost": 1500,
   "isNationalWonder": true,
   "uniques": [
    "Unavailable <when number of [Completed Policy branches] is less than [5]>",
    "Triggers a global alert upon build start",
    "Triggers a Cultural Victory upon completion",
    "Only available <when [Cultural] Victory is enabled>",
    "Cannot be hurried"
   ],
   "ru": "Проект \"Утопия\"",
   "notes": [
    "Недоступно · когда число Законченные ветви институтов меньше 5",
    "Вызывает глобальное оповещение при начале строительства",
    "Приводит к культурной победе при завершении",
    "Доступно только · когда Культурная Победа включена",
    "Нельзя ускорить"
   ]
  },
  "Cathedral": {
   "name": "Cathedral",
   "cost": 0,
   "faith": 1,
   "culture": 3,
   "happiness": 1,
   "specialistSlots": {
    "Artist": 1
   },
   "uniques": [
    "Unbuildable",
    "Only available <when religion is enabled>"
   ],
   "ru": "Собор",
   "notes": [
    "Нельзя построить",
    "Доступно только · когда религия включена"
   ]
  },
  "Monastery": {
   "name": "Monastery",
   "cost": 0,
   "culture": 2,
   "faith": 2,
   "uniques": [
    "[+1 Culture, +1 Faith] from [Wine] tiles [in this city]",
    "[+1 Culture, +1 Faith] from [Incense] tiles [in this city]",
    "Unbuildable",
    "Only available <when religion is enabled>",
    "Destroyed when the city is captured"
   ],
   "ru": "Монастырь",
   "notes": [
    "+1 культуры, +1 веры от клеток Вино в этом городе",
    "+1 культуры, +1 веры от клеток Благовония в этом городе",
    "Нельзя построить",
    "Доступно только · когда религия включена",
    "Уничтожается при захвате города"
   ]
  },
  "Mosque": {
   "name": "Mosque",
   "cost": 0,
   "culture": 2,
   "faith": 3,
   "happiness": 1,
   "uniques": [
    "Unbuildable",
    "Only available <when religion is enabled>"
   ],
   "ru": "Мечеть",
   "notes": [
    "Нельзя построить",
    "Доступно только · когда религия включена"
   ]
  },
  "Pagoda": {
   "name": "Pagoda",
   "cost": 0,
   "culture": 2,
   "faith": 2,
   "happiness": 2,
   "uniques": [
    "Unbuildable",
    "Only available <when religion is enabled>"
   ],
   "ru": "Пагода",
   "notes": [
    "Нельзя построить",
    "Доступно только · когда религия включена"
   ]
  }
 },
 "units": {
  "Worker": {
   "name": "Worker",
   "unitType": "Civilian",
   "movement": 2,
   "requiredTech": "Agriculture",
   "uniques": [
    "Can build [Land] improvements on tiles",
    "Automation is a primary action"
   ],
   "cost": 70,
   "ru": "Рабочий",
   "notes": [
    "Может создавать на клетках улучшения: Наземные"
   ]
  },
  "Settler": {
   "name": "Settler",
   "unitType": "Civilian",
   "movement": 2,
   "cost": 106,
   "requiredTech": "Agriculture",
   "uniques": [
    "Founds a new city <by consuming this unit>",
    "Excess Food converted to Production when under construction",
    "Requires at least [2] population"
   ],
   "hurryCostModifier": 20,
   "ru": "Поселенец",
   "notes": [
    "Может основать город · при растрате этого юнита",
    "Избыток еды конвертируется в производство во время сооружения",
    "Требуется как минимум 2 населения"
   ]
  },
  "Scout": {
   "name": "Scout",
   "unitType": "Scout",
   "movement": 2,
   "strength": 5,
   "cost": 25,
   "requiredTech": "Agriculture",
   "obsoleteTech": "Scientific Theory",
   "uniques": [
    "May upgrade to [Archer] through ruins-like effects",
    "Never appears as a Barbarian unit"
   ],
   "promotions": [
    "Ignore terrain cost"
   ],
   "ru": "Разведчик",
   "notes": [
    "Может быть модернизирован до Лучник через действия руин"
   ]
  },
  "Warrior": {
   "name": "Warrior",
   "unitType": "Sword",
   "movement": 2,
   "strength": 8,
   "cost": 40,
   "requiredTech": "Agriculture",
   "obsoleteTech": "Metal Casting",
   "upgradesTo": "Swordsman",
   "uniques": [
    "May upgrade to [Spearman] through ruins-like effects"
   ],
   "ru": "Воин",
   "notes": [
    "Может быть модернизирован до Копейщик через действия руин"
   ]
  },
  "Maori Warrior": {
   "name": "Maori Warrior",
   "unitType": "Sword",
   "uniqueTo": "Polynesia",
   "replaces": "Warrior",
   "movement": 2,
   "strength": 8,
   "cost": 40,
   "requiredTech": "Agriculture",
   "obsoleteTech": "Metal Casting",
   "promotions": [
    "Haka War Dance"
   ],
   "upgradesTo": "Swordsman",
   "ru": "Воин-маори"
  },
  "Jaguar": {
   "name": "Jaguar",
   "unitType": "Sword",
   "uniqueTo": "Aztecs",
   "replaces": "Warrior",
   "movement": 2,
   "strength": 8,
   "cost": 40,
   "requiredTech": "Agriculture",
   "obsoleteTech": "Metal Casting",
   "promotions": [
    "[Jaguar] ability",
    "Woodsman"
   ],
   "upgradesTo": "Swordsman",
   "ru": "Воин-ягуар"
  },
  "Brute": {
   "name": "Brute",
   "unitType": "Sword",
   "uniqueTo": "Barbarians",
   "replaces": "Warrior",
   "movement": 2,
   "strength": 8,
   "cost": 20,
   "obsoleteTech": "Metal Casting",
   "upgradesTo": "Swordsman",
   "ru": "Громила"
  },
  "Archer": {
   "name": "Archer",
   "unitType": "Archery",
   "movement": 2,
   "strength": 5,
   "rangedStrength": 7,
   "cost": 40,
   "requiredTech": "Archery",
   "obsoleteTech": "Construction",
   "upgradesTo": "Composite Bowman",
   "ru": "Лучник"
  },
  "Bowman": {
   "name": "Bowman",
   "unitType": "Archery",
   "movement": 2,
   "strength": 7,
   "rangedStrength": 9,
   "cost": 40,
   "requiredTech": "Archery",
   "obsoleteTech": "Construction",
   "replaces": "Archer",
   "uniqueTo": "Babylon",
   "upgradesTo": "Composite Bowman",
   "ru": "Меткий лучник"
  },
  "Slinger": {
   "name": "Slinger",
   "unitType": "Archery",
   "uniqueTo": "Inca",
   "replaces": "Archer",
   "movement": 2,
   "strength": 4,
   "rangedStrength": 7,
   "cost": 40,
   "requiredTech": "Archery",
   "obsoleteTech": "Construction",
   "upgradesTo": "Composite Bowman",
   "promotions": [
    "Slinger Withdraw"
   ],
   "ru": "Пращник"
  },
  "Atlatlist": {
   "name": "Atlatlist",
   "unitType": "Archery",
   "movement": 2,
   "strength": 5,
   "rangedStrength": 7,
   "cost": 36,
   "requiredTech": "Agriculture",
   "obsoleteTech": "Construction",
   "replaces": "Archer",
   "uniqueTo": "The Maya",
   "upgradesTo": "Composite Bowman",
   "ru": "Копьеметатель"
  },
  "Skirmisher": {
   "name": "Skirmisher",
   "unitType": "Archery",
   "uniqueTo": "Barbarians",
   "replaces": "Archer",
   "movement": 2,
   "strength": 4,
   "rangedStrength": 7,
   "cost": 40,
   "requiredTech": "Archery",
   "obsoleteTech": "Machinery",
   "upgradesTo": "Crossbowman",
   "ru": "Застрельщик"
  },
  "Work Boats": {
   "name": "Work Boats",
   "unitType": "Civilian Water",
   "movement": 4,
   "cost": 30,
   "requiredTech": "Sailing",
   "uniques": [
    "Cannot enter ocean tiles <before discovering [Astronomy]>",
    "May create improvements on water resources",
    "Uncapturable",
    "Automation is a primary action"
   ],
   "ru": "Рабочие лодки",
   "notes": [
    "Не может выйти в открытый океан · до исследования: Астрономия",
    "Может создавать улучшения на морских ресурсах",
    "Нельзя захватить"
   ]
  },
  "Trireme": {
   "name": "Trireme",
   "unitType": "Melee Water",
   "movement": 4,
   "strength": 10,
   "cost": 45,
   "requiredTech": "Sailing",
   "uniques": [
    "Cannot enter ocean tiles",
    "Never appears as a Barbarian unit"
   ],
   "upgradesTo": "Caravel",
   "obsoleteTech": "Astronomy",
   "ru": "Трирема",
   "notes": [
    "Не может выйти в открытый океан"
   ]
  },
  "Quinquereme": {
   "name": "Quinquereme",
   "unitType": "Melee Water",
   "uniqueTo": "Carthage",
   "replaces": "Trireme",
   "movement": 4,
   "strength": 13,
   "cost": 45,
   "requiredTech": "Sailing",
   "uniques": [
    "Cannot enter ocean tiles"
   ],
   "upgradesTo": "Caravel",
   "obsoleteTech": "Astronomy",
   "ru": "Квинкверема",
   "notes": [
    "Не может выйти в открытый океан"
   ]
  },
  "Dromon": {
   "name": "Dromon",
   "unitType": "Ranged Water",
   "uniqueTo": "Byzantium",
   "replaces": "Trireme",
   "movement": 4,
   "strength": 8,
   "rangedStrength": 10,
   "cost": 56,
   "requiredTech": "Sailing",
   "uniques": [
    "Cannot enter ocean tiles",
    "[+50]% Strength <vs [Water] units>"
   ],
   "upgradesTo": "Galleass",
   "obsoleteTech": "Astronomy",
   "ru": "Дромон",
   "notes": [
    "Не может выйти в открытый океан",
    "+50% к боевой мощи · против юнитов: Морские"
   ]
  },
  "Galley": {
   "name": "Galley",
   "unitType": "Melee Water",
   "uniqueTo": "Barbarians",
   "movement": 3,
   "strength": 7,
   "cost": 40,
   "uniques": [
    "Cannot enter ocean tiles"
   ],
   "upgradesTo": "Trireme",
   "obsoleteTech": "Astronomy",
   "ru": "Галера",
   "notes": [
    "Не может выйти в открытый океан"
   ]
  },
  "Chariot Archer": {
   "name": "Chariot Archer",
   "unitType": "Archery",
   "movement": 4,
   "strength": 6,
   "rangedStrength": 10,
   "cost": 56,
   "requiredTech": "The Wheel",
   "requiredResource": "Horses",
   "upgradesTo": "Knight",
   "obsoleteTech": "Chivalry",
   "uniques": [
    "No defensive terrain bonus",
    "Rough terrain penalty",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Лучник на колеснице",
   "notes": [
    "Нет бонуса защиты от местности",
    "Штраф пересечённой местности"
   ]
  },
  "War Chariot": {
   "name": "War Chariot",
   "unitType": "Archery",
   "uniqueTo": "Egypt",
   "replaces": "Chariot Archer",
   "movement": 5,
   "strength": 6,
   "rangedStrength": 10,
   "cost": 56,
   "requiredTech": "The Wheel",
   "upgradesTo": "Knight",
   "obsoleteTech": "Chivalry",
   "uniques": [
    "No defensive terrain bonus",
    "Rough terrain penalty"
   ],
   "ru": "Боевая колесница",
   "notes": [
    "Нет бонуса защиты от местности",
    "Штраф пересечённой местности"
   ]
  },
  "Horse Archer": {
   "name": "Horse Archer",
   "unitType": "Archery",
   "uniqueTo": "The Huns",
   "replaces": "Chariot Archer",
   "movement": 4,
   "strength": 7,
   "rangedStrength": 10,
   "cost": 56,
   "requiredTech": "The Wheel",
   "upgradesTo": "Knight",
   "obsoleteTech": "Chivalry",
   "uniques": [
    "No defensive terrain bonus"
   ],
   "promotions": [
    "Accuracy I"
   ],
   "ru": "Конный лучник",
   "notes": [
    "Нет бонуса защиты от местности"
   ]
  },
  "War Elephant": {
   "name": "War Elephant",
   "unitType": "Archery",
   "uniqueTo": "India",
   "replaces": "Chariot Archer",
   "movement": 3,
   "strength": 9,
   "rangedStrength": 11,
   "cost": 70,
   "requiredTech": "The Wheel",
   "upgradesTo": "Knight",
   "obsoleteTech": "Chivalry",
   "uniques": [
    "No defensive terrain bonus"
   ],
   "ru": "Боевой слон",
   "notes": [
    "Нет бонуса защиты от местности"
   ]
  },
  "Spearman": {
   "name": "Spearman",
   "unitType": "Sword",
   "movement": 2,
   "strength": 11,
   "cost": 56,
   "requiredTech": "Bronze Working",
   "obsoleteTech": "Civil Service",
   "upgradesTo": "Pikeman",
   "uniques": [
    "[+50]% Strength <vs [Mounted] units>"
   ],
   "ru": "Копейщик",
   "notes": [
    "+50% к боевой мощи · против юнитов: Конница"
   ]
  },
  "Hoplite": {
   "name": "Hoplite",
   "unitType": "Sword",
   "replaces": "Spearman",
   "uniqueTo": "Greece",
   "movement": 2,
   "strength": 13,
   "cost": 56,
   "requiredTech": "Bronze Working",
   "obsoleteTech": "Civil Service",
   "upgradesTo": "Pikeman",
   "uniques": [
    "[+50]% Strength <vs [Mounted] units>"
   ],
   "ru": "Гоплит",
   "notes": [
    "+50% к боевой мощи · против юнитов: Конница"
   ]
  },
  "Persian Immortal": {
   "name": "Persian Immortal",
   "unitType": "Sword",
   "replaces": "Spearman",
   "uniqueTo": "Persia",
   "movement": 2,
   "strength": 12,
   "cost": 56,
   "requiredTech": "Bronze Working",
   "obsoleteTech": "Civil Service",
   "upgradesTo": "Pikeman",
   "uniques": [
    "[+50]% Strength <vs [Mounted] units>"
   ],
   "promotions": [
    "[Persian Immortal] ability"
   ],
   "ru": "Бессмертные",
   "notes": [
    "+50% к боевой мощи · против юнитов: Конница"
   ]
  },
  "Battering Ram": {
   "name": "Battering Ram",
   "unitType": "Sword",
   "replaces": "Spearman",
   "uniqueTo": "The Huns",
   "movement": 2,
   "strength": 10,
   "cost": 75,
   "requiredTech": "Bronze Working",
   "obsoleteTech": "Physics",
   "upgradesTo": "Trebuchet",
   "uniques": [
    "[+300]% Strength <vs cities> <when attacking>",
    "No defensive terrain bonus",
    "[-33]% Strength <when defending>",
    "[-1] Sight",
    "Can only attack [City] units"
   ],
   "promotions": [
    "Cover I"
   ],
   "ru": "Таран",
   "notes": [
    "+300% к боевой мощи · против городов · когда атакует",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · когда защищается",
    "-1 к радиусу обзора",
    "Может атаковать только юниты: Город"
   ]
  },
  "Pictish Warrior": {
   "name": "Pictish Warrior",
   "unitType": "Sword",
   "replaces": "Spearman",
   "uniqueTo": "Celts",
   "movement": 2,
   "strength": 11,
   "cost": 56,
   "requiredTech": "Bronze Working",
   "obsoleteTech": "Civil Service",
   "upgradesTo": "Pikeman",
   "uniques": [
    "Earn [50]% of killed [Military] unit's [Strength] as [Faith]"
   ],
   "promotions": [
    "Pictish Courage"
   ],
   "ru": "Пиктский воин",
   "notes": [
    "Получает 50% Мощь уничтоженного Военный юнита в виде Вера"
   ]
  },
  "Marauder": {
   "name": "Marauder",
   "unitType": "Sword",
   "replaces": "Spearman",
   "uniqueTo": "Barbarians",
   "movement": 2,
   "strength": 10,
   "cost": 56,
   "requiredTech": "Bronze Working",
   "obsoleteTech": "Civil Service",
   "upgradesTo": "Pikeman",
   "uniques": [
    "[+50]% Strength <vs [Mounted] units>"
   ],
   "ru": "Мародер",
   "notes": [
    "+50% к боевой мощи · против юнитов: Конница"
   ]
  },
  "Horseman": {
   "name": "Horseman",
   "unitType": "Mounted",
   "movement": 4,
   "strength": 12,
   "cost": 75,
   "requiredTech": "Horseback Riding",
   "requiredResource": "Horses",
   "upgradesTo": "Knight",
   "obsoleteTech": "Chivalry",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[-33]% Strength <vs cities> <when attacking>"
   ],
   "hurryCostModifier": 20,
   "ru": "Всадник",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · против городов · когда атакует"
   ]
  },
  "Companion Cavalry": {
   "name": "Companion Cavalry",
   "unitType": "Mounted",
   "uniqueTo": "Greece",
   "replaces": "Horseman",
   "movement": 5,
   "strength": 14,
   "cost": 75,
   "requiredTech": "Horseback Riding",
   "upgradesTo": "Knight",
   "obsoleteTech": "Chivalry",
   "promotions": [
    "Great Generals I"
   ],
   "requiredResource": "Horses",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[-33]% Strength <vs cities> <when attacking>"
   ],
   "hurryCostModifier": 20,
   "ru": "Гетайр",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · против городов · когда атакует"
   ]
  },
  "African Forest Elephant": {
   "name": "African Forest Elephant",
   "unitType": "Mounted",
   "uniqueTo": "Carthage",
   "replaces": "Horseman",
   "movement": 3,
   "strength": 14,
   "cost": 100,
   "requiredTech": "Horseback Riding",
   "upgradesTo": "Knight",
   "obsoleteTech": "Chivalry",
   "promotions": [
    "Great Generals II"
   ],
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[-33]% Strength <vs cities> <when attacking>",
    "[-10]% Strength for enemy [Military] units in adjacent [All] tiles"
   ],
   "hurryCostModifier": 20,
   "ru": "Африканский лесной слон",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · против городов · когда атакует",
    "-10% к боевой мощи вражеских юнитов: Военный на соседних клетках Все"
   ]
  },
  "Cataphract": {
   "name": "Cataphract",
   "unitType": "Mounted",
   "uniqueTo": "Byzantium",
   "replaces": "Horseman",
   "movement": 3,
   "strength": 15,
   "cost": 75,
   "requiredTech": "Horseback Riding",
   "upgradesTo": "Knight",
   "obsoleteTech": "Chivalry",
   "requiredResource": "Horses",
   "uniques": [
    "Can move after attacking",
    "[-25]% Strength <vs cities> <when attacking>"
   ],
   "hurryCostModifier": 20,
   "ru": "Катафракт",
   "notes": [
    "Может двигаться после атаки",
    "-25% к боевой мощи · против городов · когда атакует"
   ]
  },
  "Catapult": {
   "name": "Catapult",
   "unitType": "Siege",
   "movement": 2,
   "strength": 7,
   "rangedStrength": 8,
   "cost": 75,
   "requiredTech": "Mathematics",
   "obsoleteTech": "Physics",
   "upgradesTo": "Trebuchet",
   "uniques": [
    "[+200]% Strength <vs cities> <when attacking>",
    "No defensive terrain bonus",
    "Must set up to ranged attack",
    "[-1] Sight",
    "Never appears as a Barbarian unit"
   ],
   "hurryCostModifier": 20,
   "ru": "Катапульта",
   "notes": [
    "+200% к боевой мощи · против городов · когда атакует",
    "Нет бонуса защиты от местности",
    "Должен подготовиться перед дальнобойной атакой",
    "-1 к радиусу обзора"
   ]
  },
  "Ballista": {
   "name": "Ballista",
   "unitType": "Siege",
   "replaces": "Catapult",
   "uniqueTo": "Rome",
   "movement": 2,
   "strength": 8,
   "rangedStrength": 10,
   "cost": 75,
   "requiredTech": "Mathematics",
   "obsoleteTech": "Physics",
   "upgradesTo": "Trebuchet",
   "uniques": [
    "[+200]% Strength <vs cities> <when attacking>",
    "No defensive terrain bonus",
    "Must set up to ranged attack",
    "[-1] Sight"
   ],
   "hurryCostModifier": 20,
   "ru": "Баллиста",
   "notes": [
    "+200% к боевой мощи · против городов · когда атакует",
    "Нет бонуса защиты от местности",
    "Должен подготовиться перед дальнобойной атакой",
    "-1 к радиусу обзора"
   ]
  },
  "Composite Bowman": {
   "name": "Composite Bowman",
   "unitType": "Archery",
   "movement": 2,
   "strength": 7,
   "rangedStrength": 11,
   "cost": 75,
   "requiredTech": "Construction",
   "obsoleteTech": "Machinery",
   "upgradesTo": "Crossbowman",
   "ru": "Лучник (композитный лук)"
  },
  "Swordsman": {
   "name": "Swordsman",
   "unitType": "Sword",
   "movement": 2,
   "strength": 14,
   "cost": 75,
   "requiredTech": "Iron Working",
   "upgradesTo": "Longswordsman",
   "obsoleteTech": "Steel",
   "requiredResource": "Iron",
   "hurryCostModifier": 20,
   "ru": "Мечник"
  },
  "Legion": {
   "name": "Legion",
   "unitType": "Sword",
   "uniqueTo": "Rome",
   "replaces": "Swordsman",
   "movement": 2,
   "strength": 17,
   "cost": 75,
   "requiredTech": "Iron Working",
   "upgradesTo": "Longswordsman",
   "obsoleteTech": "Gunpowder",
   "requiredResource": "Iron",
   "uniques": [
    "Can build [Road] improvements on tiles",
    "Can build [Fort] improvements on tiles"
   ],
   "hurryCostModifier": 20,
   "ru": "Легионер",
   "notes": [
    "Может создавать на клетках улучшения: Дорога",
    "Может создавать на клетках улучшения: Форт"
   ]
  },
  "Mohawk Warrior": {
   "name": "Mohawk Warrior",
   "unitType": "Sword",
   "uniqueTo": "Iroquois",
   "replaces": "Swordsman",
   "movement": 2,
   "strength": 14,
   "cost": 75,
   "requiredTech": "Iron Working",
   "upgradesTo": "Longswordsman",
   "obsoleteTech": "Gunpowder",
   "hurryCostModifier": 20,
   "promotions": [
    "[Mohawk Warrior] ability"
   ],
   "ru": "Воин-мохавк"
  },
  "Pikeman": {
   "name": "Pikeman",
   "unitType": "Sword",
   "movement": 2,
   "strength": 16,
   "cost": 90,
   "requiredTech": "Civil Service",
   "uniques": [
    "[+50]% Strength <vs [Mounted] units>"
   ],
   "upgradesTo": "Lancer",
   "obsoleteTech": "Metallurgy",
   "ru": "Пикинер",
   "notes": [
    "+50% к боевой мощи · против юнитов: Конница"
   ]
  },
  "Landsknecht": {
   "name": "Landsknecht",
   "unitType": "Sword",
   "replaces": "Pikeman",
   "uniqueTo": "Germany",
   "movement": 2,
   "strength": 16,
   "cost": 45,
   "requiredTech": "Civil Service",
   "uniques": [
    "[+50]% Strength <vs [Mounted] units>",
    "Can move immediately once bought"
   ],
   "upgradesTo": "Lancer",
   "obsoleteTech": "Metallurgy",
   "ru": "Ландскнехт",
   "notes": [
    "+50% к боевой мощи · против юнитов: Конница",
    "Может двигаться сразу после покупки"
   ]
  },
  "Galleass": {
   "name": "Galleass",
   "unitType": "Ranged Water",
   "movement": 3,
   "strength": 16,
   "rangedStrength": 17,
   "cost": 100,
   "requiredTech": "Compass",
   "obsoleteTech": "Navigation",
   "upgradesTo": "Frigate",
   "uniques": [
    "Cannot enter ocean tiles"
   ],
   "ru": "Галеас",
   "notes": [
    "Не может выйти в открытый океан"
   ]
  },
  "Knight": {
   "name": "Knight",
   "unitType": "Mounted",
   "movement": 4,
   "strength": 20,
   "cost": 120,
   "requiredTech": "Chivalry",
   "obsoleteTech": "Military Science",
   "upgradesTo": "Cavalry",
   "requiredResource": "Horses",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[-33]% Strength <vs cities> <when attacking>",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Рыцарь",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · против городов · когда атакует"
   ]
  },
  "Camel Archer": {
   "name": "Camel Archer",
   "unitType": "Archery",
   "replaces": "Knight",
   "uniqueTo": "Arabia",
   "movement": 4,
   "strength": 17,
   "rangedStrength": 21,
   "cost": 120,
   "requiredTech": "Chivalry",
   "requiredResource": "Horses",
   "upgradesTo": "Cavalry",
   "obsoleteTech": "Military Science",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus"
   ],
   "ru": "Лучник на верблюде",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности"
   ]
  },
  "Conquistador": {
   "name": "Conquistador",
   "unitType": "Mounted",
   "replaces": "Knight",
   "uniqueTo": "Spain",
   "movement": 4,
   "strength": 20,
   "cost": 135,
   "requiredTech": "Chivalry",
   "requiredResource": "Horses",
   "upgradesTo": "Cavalry",
   "obsoleteTech": "Military Science",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "Founds a new city <on foreign continents>",
    "[+2] Sight"
   ],
   "promotions": [
    "[Conquistador] ability"
   ],
   "ru": "Конкистадор",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "Может основать город · на внешних континентах",
    "+2 к радиусу обзора"
   ]
  },
  "Naresuan's Elephant": {
   "name": "Naresuan's Elephant",
   "unitType": "Mounted",
   "replaces": "Knight",
   "uniqueTo": "Siam",
   "movement": 3,
   "strength": 25,
   "cost": 120,
   "requiredTech": "Chivalry",
   "obsoleteTech": "Military Science",
   "upgradesTo": "Cavalry",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[+50]% Strength <vs [Mounted] units>",
    "[-33]% Strength <vs cities> <when attacking>"
   ],
   "ru": "Слон Наресуана",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "+50% к боевой мощи · против юнитов: Конница",
    "-33% к боевой мощи · против городов · когда атакует"
   ]
  },
  "Mandekalu Cavalry": {
   "name": "Mandekalu Cavalry",
   "unitType": "Mounted",
   "replaces": "Knight",
   "uniqueTo": "Songhai",
   "movement": 4,
   "strength": 20,
   "cost": 110,
   "requiredTech": "Chivalry",
   "requiredResource": "Horses",
   "upgradesTo": "Cavalry",
   "obsoleteTech": "Military Science",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus"
   ],
   "ru": "Всадник мандекалу",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности"
   ]
  },
  "Keshik": {
   "name": "Keshik",
   "unitType": "Archery",
   "replaces": "Knight",
   "uniqueTo": "Mongolia",
   "range": 2,
   "movement": 5,
   "strength": 15,
   "rangedStrength": 16,
   "cost": 120,
   "requiredTech": "Chivalry",
   "requiredResource": "Horses",
   "upgradesTo": "Cavalry",
   "obsoleteTech": "Military Science",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus"
   ],
   "promotions": [
    "Great Generals I",
    "Quick Study"
   ],
   "ru": "Кешиктен",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности"
   ]
  },
  "Crossbowman": {
   "name": "Crossbowman",
   "unitType": "Archery",
   "movement": 2,
   "strength": 13,
   "rangedStrength": 18,
   "cost": 120,
   "requiredTech": "Machinery",
   "upgradesTo": "Gatling Gun",
   "obsoleteTech": "Industrialization",
   "ru": "Арбалетчик"
  },
  "Chu-Ko-Nu": {
   "name": "Chu-Ko-Nu",
   "unitType": "Archery",
   "uniqueTo": "China",
   "movement": 2,
   "strength": 13,
   "rangedStrength": 14,
   "replaces": "Crossbowman",
   "cost": 120,
   "requiredTech": "Machinery",
   "upgradesTo": "Gatling Gun",
   "obsoleteTech": "Industrialization",
   "promotions": [
    "[Chu-Ko-Nu] ability"
   ],
   "ru": "Чу-ко-ну"
  },
  "Longbowman": {
   "name": "Longbowman",
   "unitType": "Archery",
   "range": 2,
   "movement": 2,
   "strength": 13,
   "rangedStrength": 18,
   "replaces": "Crossbowman",
   "uniqueTo": "England",
   "cost": 120,
   "requiredTech": "Machinery",
   "upgradesTo": "Gatling Gun",
   "obsoleteTech": "Industrialization",
   "promotions": [
    "Extended Range"
   ],
   "ru": "Лучник (длинный лук)"
  },
  "Trebuchet": {
   "name": "Trebuchet",
   "unitType": "Siege",
   "movement": 2,
   "strength": 12,
   "rangedStrength": 14,
   "cost": 120,
   "requiredTech": "Physics",
   "obsoleteTech": "Chemistry",
   "upgradesTo": "Cannon",
   "uniques": [
    "[+200]% Strength <vs cities> <when attacking>",
    "No defensive terrain bonus",
    "Must set up to ranged attack",
    "[-1] Sight",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Требушет",
   "notes": [
    "+200% к боевой мощи · против городов · когда атакует",
    "Нет бонуса защиты от местности",
    "Должен подготовиться перед дальнобойной атакой",
    "-1 к радиусу обзора"
   ]
  },
  "Hwach'a": {
   "name": "Hwach'a",
   "unitType": "Siege",
   "replaces": "Trebuchet",
   "uniqueTo": "Korea",
   "movement": 2,
   "strength": 11,
   "rangedStrength": 26,
   "cost": 120,
   "requiredTech": "Physics",
   "obsoleteTech": "Chemistry",
   "upgradesTo": "Cannon",
   "uniques": [
    "No defensive terrain bonus",
    "Must set up to ranged attack"
   ],
   "ru": "Хвачха",
   "notes": [
    "Нет бонуса защиты от местности",
    "Должен подготовиться перед дальнобойной атакой"
   ]
  },
  "Longswordsman": {
   "name": "Longswordsman",
   "unitType": "Sword",
   "movement": 2,
   "strength": 21,
   "cost": 120,
   "requiredTech": "Steel",
   "upgradesTo": "Musketman",
   "obsoleteTech": "Gunpowder",
   "requiredResource": "Iron",
   "ru": "Мечник (длинный меч)"
  },
  "Samurai": {
   "name": "Samurai",
   "unitType": "Sword",
   "replaces": "Longswordsman",
   "uniqueTo": "Japan",
   "movement": 2,
   "strength": 21,
   "cost": 120,
   "requiredTech": "Steel",
   "upgradesTo": "Musketman",
   "obsoleteTech": "Gunpowder",
   "requiredResource": "Iron",
   "promotions": [
    "Shock I",
    "Great Generals II"
   ],
   "uniques": [
    "Can instantly construct a [Fishing Boats] improvement"
   ],
   "ru": "Самурай",
   "notes": [
    "Может мгновенно создать Рыбацкие лодки"
   ]
  },
  "Berserker": {
   "name": "Berserker",
   "unitType": "Sword",
   "replaces": "Longswordsman",
   "uniqueTo": "Denmark",
   "movement": 3,
   "strength": 21,
   "cost": 120,
   "requiredTech": "Metal Casting",
   "upgradesTo": "Musketman",
   "obsoleteTech": "Metallurgy",
   "requiredResource": "Iron",
   "promotions": [
    "Amphibious"
   ],
   "hurryCostModifier": 20,
   "ru": "Берсерк"
  },
  "Caravel": {
   "name": "Caravel",
   "unitType": "Melee Water",
   "movement": 4,
   "strength": 20,
   "cost": 120,
   "requiredTech": "Astronomy",
   "upgradesTo": "Ironclad",
   "obsoleteTech": "Combustion",
   "uniques": [
    "[+1] Sight",
    "Withdraws before melee combat <with [80]% chance>"
   ],
   "hurryCostModifier": 30,
   "ru": "Каравелла",
   "notes": [
    "+1 к радиусу обзора",
    "Отступает перед ближним боем · с 80% шансом"
   ]
  },
  "Turtle Ship": {
   "name": "Turtle Ship",
   "unitType": "Melee Water",
   "replaces": "Caravel",
   "uniqueTo": "Korea",
   "movement": 4,
   "strength": 36,
   "cost": 120,
   "requiredTech": "Astronomy",
   "upgradesTo": "Ironclad",
   "obsoleteTech": "Combustion",
   "uniques": [
    "Cannot enter ocean tiles"
   ],
   "hurryCostModifier": 30,
   "ru": "Кобуксон",
   "notes": [
    "Не может выйти в открытый океан"
   ]
  },
  "Musketman": {
   "name": "Musketman",
   "unitType": "Gunpowder",
   "movement": 2,
   "strength": 24,
   "cost": 150,
   "requiredTech": "Gunpowder",
   "upgradesTo": "Rifleman",
   "obsoleteTech": "Rifling",
   "ru": "Аркебузир"
  },
  "Musketeer": {
   "name": "Musketeer",
   "unitType": "Gunpowder",
   "replaces": "Musketman",
   "uniqueTo": "France",
   "movement": 2,
   "strength": 28,
   "cost": 150,
   "requiredTech": "Gunpowder",
   "upgradesTo": "Rifleman",
   "obsoleteTech": "Rifling",
   "ru": "Мушкетёр"
  },
  "Janissary": {
   "name": "Janissary",
   "unitType": "Gunpowder",
   "replaces": "Musketman",
   "uniqueTo": "The Ottomans",
   "movement": 2,
   "strength": 24,
   "cost": 150,
   "requiredTech": "Gunpowder",
   "upgradesTo": "Rifleman",
   "obsoleteTech": "Rifling",
   "promotions": [
    "[Janissary] ability"
   ],
   "ru": "Янычар"
  },
  "Minuteman": {
   "name": "Minuteman",
   "unitType": "Gunpowder",
   "replaces": "Musketman",
   "uniqueTo": "America",
   "movement": 2,
   "strength": 24,
   "cost": 150,
   "requiredTech": "Gunpowder",
   "upgradesTo": "Rifleman",
   "obsoleteTech": "Rifling",
   "uniques": [
    "Ignores terrain cost"
   ],
   "promotions": [
    "Drill I"
   ],
   "ru": "Минитмен",
   "notes": [
    "Игнорирует штрафы ОП за местность"
   ]
  },
  "Tercio": {
   "name": "Tercio",
   "unitType": "Gunpowder",
   "replaces": "Musketman",
   "uniqueTo": "Spain",
   "movement": 2,
   "strength": 26,
   "cost": 160,
   "requiredTech": "Gunpowder",
   "upgradesTo": "Rifleman",
   "obsoleteTech": "Rifling",
   "uniques": [
    "[+50]% Strength <vs [Mounted] units>"
   ],
   "ru": "Терция",
   "notes": [
    "+50% к боевой мощи · против юнитов: Конница"
   ]
  },
  "Privateer": {
   "name": "Privateer",
   "unitType": "Melee Water",
   "movement": 5,
   "strength": 25,
   "cost": 150,
   "requiredTech": "Navigation",
   "upgradesTo": "Destroyer",
   "promotions": [
    "Coastal Raider I",
    "[Privateer] ability"
   ],
   "ru": "Капер"
  },
  "Sea Beggar": {
   "name": "Sea Beggar",
   "unitType": "Melee Water",
   "replaces": "Privateer",
   "uniqueTo": "The Netherlands",
   "movement": 5,
   "strength": 25,
   "cost": 150,
   "requiredTech": "Navigation",
   "upgradesTo": "Destroyer",
   "promotions": [
    "Coastal Raider I",
    "Coastal Raider II",
    "Supply",
    "[Privateer] ability"
   ],
   "ru": "Морские гёзы"
  },
  "Frigate": {
   "name": "Frigate",
   "unitType": "Ranged Water",
   "movement": 5,
   "strength": 25,
   "rangedStrength": 28,
   "cost": 185,
   "requiredResource": "Iron",
   "requiredTech": "Navigation",
   "obsoleteTech": "Electronics",
   "upgradesTo": "Battleship",
   "hurryCostModifier": 20,
   "ru": "Фрегат"
  },
  "Ship of the Line": {
   "name": "Ship of the Line",
   "unitType": "Ranged Water",
   "replaces": "Frigate",
   "uniqueTo": "England",
   "movement": 5,
   "strength": 30,
   "rangedStrength": 35,
   "cost": 185,
   "requiredResource": "Iron",
   "uniques": [
    "[+1] Sight"
   ],
   "requiredTech": "Navigation",
   "obsoleteTech": "Electronics",
   "upgradesTo": "Battleship",
   "hurryCostModifier": 20,
   "ru": "Линейный корабль",
   "notes": [
    "+1 к радиусу обзора"
   ]
  },
  "Lancer": {
   "name": "Lancer",
   "unitType": "Mounted",
   "movement": 4,
   "strength": 25,
   "cost": 185,
   "requiredTech": "Metallurgy",
   "requiredResource": "Horses",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[-33]% Strength <vs cities> <when attacking>",
    "Never appears as a Barbarian unit"
   ],
   "promotions": [
    "Formation I"
   ],
   "upgradesTo": "Anti-Tank Gun",
   "obsoleteTech": "Combined Arms",
   "ru": "Улан",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · против городов · когда атакует"
   ]
  },
  "Sipahi": {
   "name": "Sipahi",
   "unitType": "Mounted",
   "replaces": "Lancer",
   "uniqueTo": "The Ottomans",
   "movement": 5,
   "strength": 25,
   "cost": 185,
   "requiredTech": "Metallurgy",
   "requiredResource": "Horses",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[-33]% Strength <vs cities> <when attacking>",
    "[+1] Sight"
   ],
   "promotions": [
    "[Sipahi] ability",
    "Formation I"
   ],
   "upgradesTo": "Anti-Tank Gun",
   "obsoleteTech": "Combined Arms",
   "ru": "Сипахи",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · против городов · когда атакует",
    "+1 к радиусу обзора"
   ]
  },
  "Hakkapeliitta": {
   "name": "Hakkapeliitta",
   "unitType": "Mounted",
   "replaces": "Lancer",
   "uniqueTo": "Sweden",
   "movement": 4,
   "strength": 25,
   "cost": 185,
   "requiredTech": "Metallurgy",
   "requiredResource": "Horses",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[-33]% Strength <vs cities> <when attacking>"
   ],
   "promotions": [
    "[Hakkapeliitta] ability",
    "Formation I"
   ],
   "upgradesTo": "Anti-Tank Gun",
   "obsoleteTech": "Combined Arms",
   "ru": "Хаккапелит",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · против городов · когда атакует"
   ]
  },
  "Cannon": {
   "name": "Cannon",
   "unitType": "Siege",
   "movement": 2,
   "strength": 14,
   "rangedStrength": 20,
   "cost": 185,
   "requiredTech": "Chemistry",
   "upgradesTo": "Artillery",
   "obsoleteTech": "Dynamite",
   "uniques": [
    "[+200]% Strength <vs cities> <when attacking>",
    "No defensive terrain bonus",
    "Must set up to ranged attack",
    "[-1] Sight",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Пушка",
   "notes": [
    "+200% к боевой мощи · против городов · когда атакует",
    "Нет бонуса защиты от местности",
    "Должен подготовиться перед дальнобойной атакой",
    "-1 к радиусу обзора"
   ]
  },
  "Gatling Gun": {
   "name": "Gatling Gun",
   "unitType": "Ranged Gunpowder",
   "range": 1,
   "movement": 2,
   "strength": 30,
   "rangedStrength": 30,
   "cost": 225,
   "requiredTech": "Industrialization",
   "upgradesTo": "Machine Gun",
   "obsoleteTech": "Ballistics",
   "ru": "Пулемет Гатлинга"
  },
  "Rifleman": {
   "name": "Rifleman",
   "unitType": "Gunpowder",
   "movement": 2,
   "strength": 34,
   "cost": 225,
   "requiredTech": "Rifling",
   "obsoleteTech": "Replaceable Parts",
   "upgradesTo": "Great War Infantry",
   "ru": "Стрелок"
  },
  "Norwegian Ski Infantry": {
   "name": "Norwegian Ski Infantry",
   "unitType": "Gunpowder",
   "replaces": "Rifleman",
   "uniqueTo": "Denmark",
   "movement": 2,
   "strength": 34,
   "cost": 225,
   "requiredTech": "Rifling",
   "obsoleteTech": "Replaceable Parts",
   "upgradesTo": "Great War Infantry",
   "promotions": [
    "[Norwegian Ski Infantry] ability"
   ],
   "ru": "Норвежский лыжник"
  },
  "Carolean": {
   "name": "Carolean",
   "unitType": "Gunpowder",
   "replaces": "Rifleman",
   "uniqueTo": "Sweden",
   "movement": 2,
   "strength": 34,
   "cost": 225,
   "requiredTech": "Rifling",
   "obsoleteTech": "Replaceable Parts",
   "upgradesTo": "Great War Infantry",
   "promotions": [
    "March"
   ],
   "ru": "Каролинская пехота"
  },
  "Mehal Sefari": {
   "name": "Mehal Sefari",
   "unitType": "Gunpowder",
   "replaces": "Rifleman",
   "uniqueTo": "Ethiopia",
   "movement": 2,
   "strength": 34,
   "cost": 200,
   "requiredTech": "Rifling",
   "obsoleteTech": "Replaceable Parts",
   "upgradesTo": "Great War Infantry",
   "promotions": [
    "Drill I",
    "Home Sweet Home"
   ],
   "ru": "Мехал Сефари"
  },
  "Cavalry": {
   "name": "Cavalry",
   "unitType": "Mounted",
   "movement": 4,
   "strength": 34,
   "cost": 225,
   "requiredTech": "Military Science",
   "obsoleteTech": "Combustion",
   "requiredResource": "Horses",
   "upgradesTo": "Landship",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[-33]% Strength <vs cities> <when attacking>",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Кавалерия",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · против городов · когда атакует"
   ]
  },
  "Cossack": {
   "name": "Cossack",
   "unitType": "Mounted",
   "replaces": "Cavalry",
   "uniqueTo": "Russia",
   "movement": 4,
   "strength": 34,
   "cost": 225,
   "requiredTech": "Military Science",
   "obsoleteTech": "Combustion",
   "requiredResource": "Horses",
   "upgradesTo": "Landship",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[-33]% Strength <vs cities> <when attacking>"
   ],
   "promotions": [
    "[Cossack] ability"
   ],
   "ru": "Казак",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · против городов · когда атакует"
   ]
  },
  "Hussar": {
   "name": "Hussar",
   "unitType": "Mounted",
   "replaces": "Cavalry",
   "uniqueTo": "Austria",
   "movement": 5,
   "strength": 34,
   "cost": 225,
   "requiredTech": "Military Science",
   "obsoleteTech": "Combustion",
   "requiredResource": "Horses",
   "upgradesTo": "Landship",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "[-33]% Strength <vs cities> <when attacking>",
    "[+1] Sight"
   ],
   "promotions": [
    "[Hussar] ability"
   ],
   "ru": "Гусар",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности",
    "-33% к боевой мощи · против городов · когда атакует",
    "+1 к радиусу обзора"
   ]
  },
  "Ironclad": {
   "name": "Ironclad",
   "unitType": "Melee Water",
   "movement": 3,
   "strength": 45,
   "cost": 250,
   "requiredTech": "Steam Power",
   "requiredResource": "Coal",
   "upgradesTo": "Destroyer",
   "obsoleteTech": "Combustion",
   "uniques": [
    "[+33]% Strength <vs cities>",
    "Double movement in [Coast]",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Броненосец",
   "notes": [
    "+33% к боевой мощи · против городов",
    "Двукратная скорость перемещения через Побережье"
   ]
  },
  "Artillery": {
   "name": "Artillery",
   "unitType": "Siege",
   "movement": 2,
   "strength": 21,
   "rangedStrength": 28,
   "range": 3,
   "cost": 320,
   "requiredTech": "Dynamite",
   "upgradesTo": "Rocket Artillery",
   "uniques": [
    "[+200]% Strength <vs cities> <when attacking>",
    "No defensive terrain bonus",
    "Must set up to ranged attack",
    "[-1] Sight",
    "Never appears as a Barbarian unit"
   ],
   "promotions": [
    "Indirect Fire"
   ],
   "ru": "Артиллерия",
   "notes": [
    "+200% к боевой мощи · против городов · когда атакует",
    "Нет бонуса защиты от местности",
    "Должен подготовиться перед дальнобойной атакой",
    "-1 к радиусу обзора"
   ]
  },
  "Submarine": {
   "name": "Submarine",
   "unitType": "Submarine",
   "movement": 5,
   "strength": 35,
   "rangedStrength": 60,
   "cost": 325,
   "requiredTech": "Refrigeration",
   "upgradesTo": "Nuclear Submarine",
   "uniques": [
    "[+75]% Strength <when attacking>",
    "Can only attack [Water] tiles",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Подлодка",
   "notes": [
    "+75% к боевой мощи · когда атакует",
    "Может атаковать только Морские клетки"
   ]
  },
  "Great War Infantry": {
   "name": "Great War Infantry",
   "unitType": "Gunpowder",
   "movement": 2,
   "strength": 50,
   "cost": 320,
   "requiredTech": "Replaceable Parts",
   "upgradesTo": "Infantry",
   "obsoleteTech": "Plastics",
   "ru": "Пехота ПМВ"
  },
  "Foreign Legion": {
   "name": "Foreign Legion",
   "unitType": "Gunpowder",
   "replaces": "Great War Infantry",
   "uniqueTo": "France",
   "movement": 2,
   "strength": 50,
   "cost": 320,
   "requiredTech": "Replaceable Parts",
   "upgradesTo": "Infantry",
   "obsoleteTech": "Plastics",
   "uniques": [
    "[+20]% Strength <when fighting in [Foreign Land] tiles>"
   ],
   "ru": "Иностранный легион",
   "notes": [
    "+20% к боевой мощи · когда сражается на клетках Чужая территория"
   ]
  },
  "Triplane": {
   "name": "Triplane",
   "unitType": "Fighter",
   "movement": 1,
   "strength": 35,
   "rangedStrength": 35,
   "range": 5,
   "interceptRange": 5,
   "cost": 325,
   "requiredTech": "Flight",
   "requiredResource": "Oil",
   "upgradesTo": "Fighter",
   "obsoleteTech": "Radar",
   "uniques": [
    "[50]% chance to intercept air attacks",
    "[+150]% Strength <vs [Bomber] units>",
    "[+150]% Strength <vs [Helicopter] units>"
   ],
   "ru": "Триплан",
   "notes": [
    "50% шанс перехватить воздушные атаки",
    "+150% к боевой мощи · против юнитов: Бомбардировщик",
    "+150% к боевой мощи · против юнитов: Вертолет"
   ]
  },
  "Great War Bomber": {
   "name": "Great War Bomber",
   "unitType": "Bomber",
   "movement": 1,
   "strength": 50,
   "rangedStrength": 50,
   "range": 6,
   "cost": 325,
   "requiredTech": "Flight",
   "requiredResource": "Oil",
   "upgradesTo": "Bomber",
   "obsoleteTech": "Radar",
   "ru": "Трехмоторный бомбардировщик"
  },
  "Infantry": {
   "name": "Infantry",
   "unitType": "Gunpowder",
   "movement": 2,
   "strength": 70,
   "cost": 375,
   "requiredTech": "Plastics",
   "upgradesTo": "Mechanized Infantry",
   "obsoleteTech": "Mobile Tactics",
   "ru": "Пехота"
  },
  "Carrier": {
   "name": "Carrier",
   "unitType": "Aircraft Carrier",
   "movement": 5,
   "strength": 40,
   "cost": 375,
   "requiredTech": "Electronics",
   "uniques": [
    "Cannot attack",
    "Can carry [2] [Aircraft] units"
   ],
   "ru": "Авианосец",
   "notes": [
    "Не может атаковать",
    "Может переносить 2 юнитов: Самолёт"
   ]
  },
  "Battleship": {
   "name": "Battleship",
   "unitType": "Ranged Water",
   "movement": 5,
   "strength": 55,
   "rangedStrength": 55,
   "range": 3,
   "cost": 375,
   "requiredResource": "Oil",
   "requiredTech": "Electronics",
   "uniques": [
    "Never appears as a Barbarian unit"
   ],
   "promotions": [
    "Indirect Fire"
   ],
   "ru": "Линкор"
  },
  "Machine Gun": {
   "name": "Machine Gun",
   "unitType": "Ranged Gunpowder",
   "range": 1,
   "movement": 2,
   "strength": 60,
   "rangedStrength": 60,
   "cost": 350,
   "requiredTech": "Ballistics",
   "upgradesTo": "Mechanized Infantry",
   "ru": "Пулемёт"
  },
  "Anti-Aircraft Gun": {
   "name": "Anti-Aircraft Gun",
   "unitType": "Gunpowder",
   "movement": 2,
   "interceptRange": 2,
   "strength": 50,
   "cost": 375,
   "requiredTech": "Ballistics",
   "upgradesTo": "Mobile SAM",
   "obsoleteTech": "Rocketry",
   "uniques": [
    "[100]% chance to intercept air attacks",
    "[+150]% Strength <vs [Air] units>",
    "[+150]% Strength <vs [Helicopter] units>",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Зенитное орудие",
   "notes": [
    "100% шанс перехватить воздушные атаки",
    "+150% к боевой мощи · против юнитов: Воздушные",
    "+150% к боевой мощи · против юнитов: Вертолет"
   ]
  },
  "Landship": {
   "name": "Landship",
   "unitType": "Armored",
   "movement": 4,
   "strength": 60,
   "cost": 350,
   "requiredTech": "Combustion",
   "requiredResource": "Oil",
   "upgradesTo": "Tank",
   "obsoleteTech": "Combined Arms",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Танкетка",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности"
   ]
  },
  "Destroyer": {
   "name": "Destroyer",
   "unitType": "Melee Water",
   "movement": 6,
   "strength": 55,
   "interceptRange": 2,
   "cost": 375,
   "requiredTech": "Combustion",
   "uniques": [
    "Can see invisible [Submarine] units",
    "[40]% chance to intercept air attacks",
    "Withdraws before melee combat <with [80]% chance>",
    "[+100]% Strength <vs [Submarine] units>"
   ],
   "ru": "Эсминец",
   "notes": [
    "Может обнаруживать невидимые юниты: Подлодка",
    "40% шанс перехватить воздушные атаки",
    "Отступает перед ближним боем · с 80% шансом",
    "+100% к боевой мощи · против юнитов: Подлодка"
   ]
  },
  "Marine": {
   "name": "Marine",
   "unitType": "Gunpowder",
   "movement": 2,
   "strength": 65,
   "cost": 400,
   "requiredTech": "Pharmaceuticals",
   "promotions": [
    "Amphibious"
   ],
   "uniques": [
    "[+1] Sight <when [Embarked]>",
    "[+100]% Strength <when defending> <when [Embarked]>"
   ],
   "ru": "Морской пехотинец",
   "notes": [
    "+1 к радиусу обзора · когда Погруженные",
    "+100% к боевой мощи · когда защищается · когда Погруженные"
   ]
  },
  "Fighter": {
   "name": "Fighter",
   "unitType": "Fighter",
   "movement": 1,
   "strength": 45,
   "rangedStrength": 45,
   "range": 8,
   "interceptRange": 8,
   "cost": 375,
   "requiredTech": "Radar",
   "requiredResource": "Oil",
   "upgradesTo": "Jet Fighter",
   "uniques": [
    "[100]% chance to intercept air attacks",
    "[+150]% Strength <vs [Bomber] units>",
    "[+150]% Strength <vs [Helicopter] units>"
   ],
   "ru": "Истребитель",
   "notes": [
    "100% шанс перехватить воздушные атаки",
    "+150% к боевой мощи · против юнитов: Бомбардировщик",
    "+150% к боевой мощи · против юнитов: Вертолет"
   ]
  },
  "Zero": {
   "name": "Zero",
   "unitType": "Fighter",
   "replaces": "Fighter",
   "uniqueTo": "Japan",
   "movement": 1,
   "strength": 45,
   "rangedStrength": 45,
   "range": 8,
   "interceptRange": 8,
   "cost": 375,
   "requiredTech": "Radar",
   "upgradesTo": "Jet Fighter",
   "uniques": [
    "[100]% chance to intercept air attacks",
    "[+150]% Strength <vs [Bomber] units>",
    "[+150]% Strength <vs [Helicopter] units>"
   ],
   "promotions": [
    "[Zero] ability"
   ],
   "ru": "Истребитель \"Зеро\"",
   "notes": [
    "100% шанс перехватить воздушные атаки",
    "+150% к боевой мощи · против юнитов: Бомбардировщик",
    "+150% к боевой мощи · против юнитов: Вертолет"
   ]
  },
  "Bomber": {
   "name": "Bomber",
   "unitType": "Bomber",
   "movement": 1,
   "strength": 65,
   "rangedStrength": 65,
   "range": 10,
   "cost": 375,
   "requiredTech": "Radar",
   "requiredResource": "Oil",
   "upgradesTo": "Stealth Bomber",
   "ru": "Бомбардировщик"
  },
  "B17": {
   "name": "B17",
   "unitType": "Bomber",
   "replaces": "Bomber",
   "uniqueTo": "America",
   "movement": 1,
   "strength": 70,
   "rangedStrength": 70,
   "range": 10,
   "cost": 375,
   "requiredTech": "Radar",
   "requiredResource": "Oil",
   "promotions": [
    "Evasion",
    "Siege I"
   ],
   "upgradesTo": "Stealth Bomber",
   "ru": "Бомбардировщик B-17"
  },
  "Paratrooper": {
   "name": "Paratrooper",
   "unitType": "Gunpowder",
   "movement": 2,
   "strength": 65,
   "cost": 375,
   "requiredTech": "Radar",
   "uniques": [
    "May Paradrop to [Land] tiles up to [5] tiles away <in [{Friendly} {Land}] tiles>",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Парашютист",
   "notes": [
    "Может десантироваться к Наземные клеткам на расстоянии 5 клеток · на клетках {Friendly} {Land}"
   ]
  },
  "Tank": {
   "name": "Tank",
   "unitType": "Armored",
   "movement": 5,
   "strength": 70,
   "cost": 375,
   "requiredTech": "Combined Arms",
   "requiredResource": "Oil",
   "upgradesTo": "Modern Armor",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Танк",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности"
   ]
  },
  "Panzer": {
   "name": "Panzer",
   "unitType": "Armored",
   "uniqueTo": "Germany",
   "replaces": "Tank",
   "movement": 6,
   "strength": 80,
   "cost": 375,
   "requiredTech": "Combined Arms",
   "requiredResource": "Oil",
   "upgradesTo": "Modern Armor",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus"
   ],
   "ru": "Танк \"Тигр\"",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности"
   ]
  },
  "Anti-Tank Gun": {
   "name": "Anti-Tank Gun",
   "unitType": "Gunpowder",
   "movement": 2,
   "strength": 50,
   "cost": 300,
   "requiredTech": "Combined Arms",
   "upgradesTo": "Helicopter Gunship",
   "uniques": [
    "[+100]% Strength <vs [Armored] units>",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Противотанковое орудие",
   "notes": [
    "+100% к боевой мощи · против юнитов: Бронированный"
   ]
  },
  "Atomic Bomb": {
   "name": "Atomic Bomb",
   "unitType": "Atomic Bomber",
   "movement": 1,
   "strength": 150,
   "rangedStrength": 150,
   "range": 10,
   "cost": 600,
   "requiredTech": "Nuclear Fission",
   "requiredResource": "Uranium",
   "promotions": [
    "Evasion"
   ],
   "uniques": [
    "Nuclear weapon of Strength [1]",
    "Only available <if [Manhattan Project] is constructed>",
    "Self-destructs when attacking",
    "Blast radius [2]"
   ],
   "ru": "Атомная бомба",
   "notes": [
    "Ядерное оружие с силой 1",
    "Доступно только · если имеется: Манхэттенский проект",
    "Самоуничтожается при атаке",
    "Радиус взрыва 2"
   ]
  },
  "Rocket Artillery": {
   "name": "Rocket Artillery",
   "unitType": "Siege",
   "movement": 2,
   "strength": 45,
   "rangedStrength": 60,
   "range": 3,
   "cost": 425,
   "requiredTech": "Rocketry",
   "requiredResource": "Aluminum",
   "uniques": [
    "[+200]% Strength <vs cities> <when attacking>",
    "No defensive terrain bonus",
    "[-1] Sight",
    "Never appears as a Barbarian unit"
   ],
   "promotions": [
    "Indirect Fire"
   ],
   "ru": "Ракетная артиллерия",
   "notes": [
    "+200% к боевой мощи · против городов · когда атакует",
    "Нет бонуса защиты от местности",
    "-1 к радиусу обзора"
   ]
  },
  "Mobile SAM": {
   "name": "Mobile SAM",
   "unitType": "Gunpowder",
   "movement": 3,
   "interceptRange": 2,
   "strength": 65,
   "cost": 425,
   "requiredTech": "Rocketry",
   "uniques": [
    "[100]% chance to intercept air attacks",
    "[+150]% Strength <vs [Air] units>",
    "[+150]% Strength <vs [Helicopter] units>",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Мобильный ЗРК",
   "notes": [
    "100% шанс перехватить воздушные атаки",
    "+150% к боевой мощи · против юнитов: Воздушные",
    "+150% к боевой мощи · против юнитов: Вертолет"
   ]
  },
  "Guided Missile": {
   "name": "Guided Missile",
   "unitType": "Missile",
   "movement": 1,
   "strength": 60,
   "rangedStrength": 60,
   "range": 8,
   "cost": 150,
   "requiredTech": "Advanced Ballistics",
   "uniques": [
    "[-100]% maintenance costs"
   ],
   "ru": "Управляемая ракета",
   "notes": [
    "-100% к стоимости обслуживания"
   ]
  },
  "Nuclear Missile": {
   "name": "Nuclear Missile",
   "unitType": "Missile",
   "movement": 1,
   "strength": 300,
   "rangedStrength": 300,
   "range": 12,
   "cost": 1000,
   "requiredTech": "Advanced Ballistics",
   "uniques": [
    "Nuclear weapon of Strength [2]",
    "Only available <if [Manhattan Project] is constructed>",
    "Blast radius [2]",
    "Consumes [2] [Uranium]"
   ],
   "ru": "Ядерная ракета",
   "notes": [
    "Ядерное оружие с силой 2",
    "Доступно только · если имеется: Манхэттенский проект",
    "Радиус взрыва 2",
    "Потребляет 2 Уран"
   ]
  },
  "Helicopter Gunship": {
   "name": "Helicopter Gunship",
   "unitType": "Helicopter",
   "movement": 6,
   "strength": 60,
   "cost": 425,
   "requiredTech": "Computers",
   "requiredResource": "Aluminum",
   "uniques": [
    "[+100]% Strength <vs [Armored] units>",
    "No defensive terrain bonus",
    "Can move after attacking",
    "All tiles cost 1 movement",
    "Ignores Zone of Control",
    "Unable to capture cities",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Боевой вертолет",
   "notes": [
    "+100% к боевой мощи · против юнитов: Бронированный",
    "Нет бонуса защиты от местности",
    "Может двигаться после атаки",
    "Все клетки обходятся в 1 передвижение",
    "Игнорирует зоны контроля",
    "Не может захватывать города"
   ]
  },
  "Nuclear Submarine": {
   "name": "Nuclear Submarine",
   "unitType": "Submarine",
   "movement": 6,
   "strength": 50,
   "range": 3,
   "rangedStrength": 85,
   "cost": 425,
   "requiredTech": "Telecommunications",
   "uniques": [
    "[+75]% Strength <when attacking>",
    "Can only attack [Water] tiles",
    "[+1] Sight",
    "Can carry [2] [Missile] units",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Атомная подлодка",
   "notes": [
    "+75% к боевой мощи · когда атакует",
    "Может атаковать только Морские клетки",
    "+1 к радиусу обзора",
    "Может переносить 2 юнитов: Ракета"
   ]
  },
  "Mechanized Infantry": {
   "name": "Mechanized Infantry",
   "unitType": "Gunpowder",
   "movement": 3,
   "strength": 90,
   "cost": 375,
   "requiredTech": "Mobile Tactics",
   "uniques": [
    "Never appears as a Barbarian unit"
   ],
   "ru": "Мотопехота"
  },
  "Missile Cruiser": {
   "name": "Missile Cruiser",
   "unitType": "Ranged Water",
   "movement": 7,
   "strength": 80,
   "rangedStrength": 100,
   "range": 3,
   "interceptRange": 2,
   "cost": 425,
   "requiredTech": "Robotics",
   "uniques": [
    "[100]% chance to intercept air attacks",
    "Can see invisible [Submarine] units",
    "Can carry [3] [Missile] units",
    "[+100]% Strength <vs [Submarine] units>",
    "Never appears as a Barbarian unit"
   ],
   "promotions": [
    "Indirect Fire"
   ],
   "ru": "Ракетный крейсер",
   "notes": [
    "100% шанс перехватить воздушные атаки",
    "Может обнаруживать невидимые юниты: Подлодка",
    "Может переносить 3 юнитов: Ракета",
    "+100% к боевой мощи · против юнитов: Подлодка"
   ]
  },
  "Modern Armor": {
   "name": "Modern Armor",
   "unitType": "Armored",
   "movement": 5,
   "strength": 100,
   "cost": 425,
   "requiredTech": "Lasers",
   "requiredResource": "Aluminum",
   "upgradesTo": "Giant Death Robot",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Современный танк",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности"
   ]
  },
  "Jet Fighter": {
   "name": "Jet Fighter",
   "unitType": "Fighter",
   "movement": 1,
   "strength": 75,
   "rangedStrength": 75,
   "range": 10,
   "interceptRange": 10,
   "cost": 425,
   "requiredTech": "Lasers",
   "requiredResource": "Aluminum",
   "uniques": [
    "[100]% chance to intercept air attacks",
    "[+150]% Strength <vs [Bomber] units>",
    "[+150]% Strength <vs [Helicopter] units>"
   ],
   "ru": "Реактивный истребитель",
   "notes": [
    "100% шанс перехватить воздушные атаки",
    "+150% к боевой мощи · против юнитов: Бомбардировщик",
    "+150% к боевой мощи · против юнитов: Вертолет"
   ]
  },
  "Giant Death Robot": {
   "name": "Giant Death Robot",
   "unitType": "Armored",
   "movement": 5,
   "strength": 150,
   "cost": 425,
   "requiredTech": "Nuclear Fusion",
   "requiredResource": "Uranium",
   "uniques": [
    "Can move after attacking",
    "No defensive terrain bonus",
    "Never appears as a Barbarian unit"
   ],
   "ru": "Гигантский робот смерти",
   "notes": [
    "Может двигаться после атаки",
    "Нет бонуса защиты от местности"
   ]
  },
  "Stealth Bomber": {
   "name": "Stealth Bomber",
   "unitType": "Bomber",
   "movement": 2,
   "strength": 85,
   "rangedStrength": 85,
   "range": 20,
   "cost": 425,
   "requiredTech": "Stealth",
   "requiredResource": "Aluminum",
   "uniques": [
    "Damage taken from interception reduced by [100]%",
    "Cannot be carried by [Carrier] units",
    "[+4] Sight",
    "Can see over obstacles"
   ],
   "promotions": [
    "Evasion"
   ],
   "ru": "Бомбардировщик \"Стелс\"",
   "notes": [
    "Урон от перехвата уменьшен на 100%",
    "Не может переноситься юнитами: Авианосец",
    "+4 к радиусу обзора",
    "Может видеть сквозь препятствия"
   ]
  },
  "Great Artist": {
   "name": "Great Artist",
   "unitType": "Civilian",
   "uniques": [
    "Empire enters a [8]-turn Golden Age <by consuming this unit>",
    "Can instantly construct a [Landmark] improvement <by consuming this unit>",
    "Is part of Great Person group [Great Person]",
    "[This Unit] gets a name from the [Artist] group",
    "Great Person - [Culture]",
    "Unbuildable",
    "Uncapturable"
   ],
   "movement": 2,
   "ru": "Великий художник",
   "notes": [
    "Империя вступает в золотой век на 8 ходов · при растрате этого юнита",
    "Может мгновенно создать Памятник · при растрате этого юнита",
    "Часть группы Великих людей Великий человек",
    "Этот юнит получает имя из группы Художник",
    "Великий человек - Культура",
    "Нельзя построить",
    "Нельзя захватить"
   ]
  },
  "Great Scientist": {
   "name": "Great Scientist",
   "unitType": "Civilian",
   "uniques": [
    "Can hurry technology research",
    "Can instantly construct a [Academy] improvement <by consuming this unit>",
    "Is part of Great Person group [Great Person]",
    "[This Unit] gets a name from the [Scientist] group",
    "Great Person - [Science]",
    "Unbuildable",
    "Uncapturable"
   ],
   "movement": 2,
   "ru": "Великий учёный",
   "notes": [
    "Может ускорить изучение технологии",
    "Может мгновенно создать Академия · при растрате этого юнита",
    "Часть группы Великих людей Великий человек",
    "Этот юнит получает имя из группы Учёный",
    "Великий человек - Наука",
    "Нельзя построить",
    "Нельзя захватить"
   ]
  },
  "Great Merchant": {
   "name": "Great Merchant",
   "unitType": "Civilian",
   "uniques": [
    "Can undertake a trade mission with City-State, giving a large sum of gold and [30] Influence",
    "Can instantly construct a [Customs house] improvement <by consuming this unit>",
    "Is part of Great Person group [Great Person]",
    "[This Unit] gets a name from the [Merchant] group",
    "Great Person - [Gold]",
    "Unbuildable",
    "Uncapturable"
   ],
   "movement": 2,
   "ru": "Великий торговец",
   "notes": [
    "Может заключить торговый договор с городом-государством, что принесет большое количество золота и 30 влияния",
    "Может мгновенно создать Таможня · при растрате этого юнита",
    "Часть группы Великих людей Великий человек",
    "Этот юнит получает имя из группы Торговец",
    "Великий человек - Золото",
    "Нельзя построить",
    "Нельзя захватить"
   ]
  },
  "Great Engineer": {
   "name": "Great Engineer",
   "unitType": "Civilian",
   "uniques": [
    "Can speed up construction of a building",
    "Can instantly construct a [Manufactory] improvement <by consuming this unit>",
    "Is part of Great Person group [Great Person]",
    "[This Unit] gets a name from the [Engineer] group",
    "Great Person - [Production]",
    "Unbuildable",
    "Uncapturable"
   ],
   "movement": 2,
   "ru": "Великий инженер",
   "notes": [
    "Может ускорить строительство здания",
    "Может мгновенно создать Мануфактура · при растрате этого юнита",
    "Часть группы Великих людей Великий человек",
    "Этот юнит получает имя из группы Инженер",
    "Великий человек - Производство",
    "Нельзя построить",
    "Нельзя захватить"
   ]
  },
  "Great Prophet": {
   "name": "Great Prophet",
   "unitType": "Civilian",
   "uniques": [
    "Can instantly construct a [Holy site] improvement <by consuming this unit> <if it hasn't used other actions yet>",
    "Can Spread Religion <for [2] movement> <[4] times> <after which this unit is consumed>",
    "Removes other religions when spreading religion",
    "May found a religion <by consuming this unit> <if it hasn't used other actions yet>",
    "May enhance a religion <by consuming this unit>  <if it hasn't used other actions yet>",
    "Is part of Great Person group [Prophet]",
    "[This Unit] gets a name from the [Prophet] group",
    "May enter foreign tiles without open borders",
    "[-1] Sight",
    "Great Person - [Faith]",
    "Unbuildable",
    "Religious Unit",
    "Only available <when religion is enabled>",
    "Takes your religion over the one in their birth city"
   ],
   "movement": 2,
   "religiousStrength": 1000,
   "ru": "Великий пророк",
   "notes": [
    "Может мгновенно создать Святыня · при растрате этого юнита · если ещё не использовался для других действий",
    "Может распространять религию · за 2 движения · 4 раз(а) · после чего юнит израсходуется",
    "Очищает от остальных религий при распространении своей",
    "Может основать религию · при растрате этого юнита · если ещё не использовался для других действий",
    "Часть группы Великих людей Пророк",
    "Этот юнит получает имя из группы Пророк",
    "Может заходить на чужие клетки без открытых границ",
    "-1 к радиусу обзора",
    "Великий человек - Вера",
    "Нельзя построить",
    "Религиозный юнит",
    "Доступно только · когда религия включена",
    "Принимает вашу религию вместо той, что исповедуется в городе возникновения"
   ]
  },
  "Great General": {
   "name": "Great General",
   "unitType": "Civilian",
   "uniques": [
    "[+15]% Strength bonus for [{Military} {Land}] units within [2] tiles",
    "Can instantly construct a [Citadel] improvement <by consuming this unit>",
    "Can be earned through combat <for [Land] units>",
    "Is part of Great Person group [General]",
    "[This Unit] gets a name from the [General] group",
    "Great Person - [War]",
    "Unbuildable",
    "Uncapturable"
   ],
   "movement": 2,
   "ru": "Великий полководец",
   "notes": [
    "+15% бонус к боевой мощи юнитов: {Military} {Land} вблизи 2 клеток",
    "Может мгновенно создать Цитадель · при растрате этого юнита",
    "Может быть получено через бой · для юнитов: Наземные",
    "Часть группы Великих людей Полководец",
    "Этот юнит получает имя из группы Полководец",
    "Великий человек - Война",
    "Нельзя построить",
    "Нельзя захватить"
   ]
  },
  "Khan": {
   "name": "Khan",
   "unitType": "Civilian",
   "uniqueTo": "Mongolia",
   "replaces": "Great General",
   "uniques": [
    "[+15]% Strength bonus for [Military] units within [2] tiles",
    "All adjacent units heal [+15] HP when healing",
    "[+15] HP when healing",
    "Can instantly construct a [Citadel] improvement <by consuming this unit>",
    "Can be earned through combat <for [Land] units>",
    "Is part of Great Person group [General]",
    "[This Unit] gets a name from the [Khan] group",
    "Great Person - [War]",
    "Unbuildable",
    "Uncapturable"
   ],
   "movement": 5,
   "ru": "Хан",
   "notes": [
    "+15% бонус к боевой мощи юнитов: Военный вблизи 2 клеток",
    "Все соседние юниты восстанавливают +15 ОЗ при лечении",
    "+15 ОЗ, когда лечится",
    "Может мгновенно создать Цитадель · при растрате этого юнита",
    "Может быть получено через бой · для юнитов: Наземные",
    "Часть группы Великих людей Полководец",
    "Этот юнит получает имя из группы Хан",
    "Великий человек - Война",
    "Нельзя построить",
    "Нельзя захватить"
   ]
  },
  "Great Admiral": {
   "name": "Great Admiral",
   "unitType": "Civilian Water",
   "uniques": [
    "May Paradrop to [{your} {Coastal} {City center}] tiles up to [25] tiles away <in [City center] tiles>",
    "[+15]% Strength bonus for [{Military} {Water}] units within [2] tiles",
    "Can be earned through combat <for [Water] units>",
    "Is part of Great Person group [Admiral]",
    "[This Unit] gets a name from the [Admiral] group",
    "Great Person - [War]",
    "Unbuildable",
    "Uncapturable"
   ],
   "movement": 4,
   "ru": "Великий адмирал",
   "notes": [
    "Может десантироваться к {your} {Coastal} {City center} клеткам на расстоянии 25 клеток · на клетках Центр города",
    "+15% бонус к боевой мощи юнитов: {Military} {Water} вблизи 2 клеток",
    "Может быть получено через бой · для юнитов: Морские",
    "Часть группы Великих людей Адмирал",
    "Этот юнит получает имя из группы Адмирал",
    "Великий человек - Война",
    "Нельзя построить",
    "Нельзя захватить"
   ]
  },
  "Missionary": {
   "name": "Missionary",
   "unitType": "Civilian",
   "uniques": [
    "Can Spread Religion <for [4] movement> <[2] times> <after which this unit is consumed>",
    "May enter foreign tiles without open borders, but loses [250] religious strength each turn it ends there",
    "Can be purchased with [Faith] [in all cities in which the majority religion is a major religion]",
    "[-1] Sight",
    "Unbuildable",
    "Religious Unit",
    "Only available <when religion is enabled>"
   ],
   "movement": 4,
   "religiousStrength": 1000,
   "ru": "Миссионер",
   "notes": [
    "Может распространять религию · за 4 движения · 2 раз(а) · после чего юнит израсходуется",
    "Может входить на чужие клетки без открытых границ, но теряет 250 религиозной мощи каждый ход",
    "Можно купить за Вера во всех городах, в которых большинство исповедует доминирующую религию",
    "-1 к радиусу обзора",
    "Нельзя построить",
    "Религиозный юнит",
    "Доступно только · когда религия включена"
   ]
  },
  "Inquisitor": {
   "name": "Inquisitor",
   "unitType": "Civilian",
   "uniques": [
    "Prevents spreading of religion to the city it is next to",
    "Can remove other religions from cities <in [Friendly] tiles> <once> <after which this unit is consumed>",
    "Can be purchased with [Faith] [in all cities in which the majority religion is a major religion]",
    "[+1] Sight",
    "Only available <when religion is enabled>",
    "Unbuildable",
    "Religious Unit"
   ],
   "movement": 3,
   "ru": "Инквизитор",
   "notes": [
    "Предотвращает распространение религии в рядом стоящем городе",
    "Может удалять другие религии из городов · на клетках Дружелюбный · один раз · после чего юнит израсходуется",
    "Можно купить за Вера во всех городах, в которых большинство исповедует доминирующую религию",
    "+1 к радиусу обзора",
    "Доступно только · когда религия включена",
    "Нельзя построить",
    "Религиозный юнит"
   ]
  },
  "SS Booster": {
   "name": "SS Booster",
   "unitType": "Civilian",
   "movement": 2,
   "cost": 750,
   "requiredTech": "Advanced Ballistics",
   "requiredResource": "Aluminum",
   "uniques": [
    "Spaceship part",
    "Cannot be purchased",
    "Only available <if [Apollo Program] is constructed>",
    "Uncapturable",
    "Can be added to [The Spaceship] in the Capital",
    "Limited to [3] per Civilization",
    "Only available <when [Scientific] Victory is enabled>"
   ],
   "ru": "Ракета-носитель КК",
   "notes": [
    "Часть космического корабля",
    "Нельзя купить",
    "Доступно только · если имеется: Программа \"Аполлон\"",
    "Нельзя захватить",
    "Может быть вставлен в Космический корабль в столице",
    "До 3 штук на цивилизацию",
    "Доступно только · когда Научная Победа включена"
   ]
  },
  "SS Cockpit": {
   "name": "SS Cockpit",
   "unitType": "Civilian",
   "movement": 2,
   "cost": 750,
   "requiredTech": "Satellites",
   "requiredResource": "Aluminum",
   "uniques": [
    "Spaceship part",
    "Cannot be purchased",
    "Only available <if [Apollo Program] is constructed>",
    "Uncapturable",
    "Can be added to [The Spaceship] in the Capital",
    "Limited to [1] per Civilization",
    "Only available <when [Scientific] Victory is enabled>"
   ],
   "ru": "Мостик КК",
   "notes": [
    "Часть космического корабля",
    "Нельзя купить",
    "Доступно только · если имеется: Программа \"Аполлон\"",
    "Нельзя захватить",
    "Может быть вставлен в Космический корабль в столице",
    "До 1 штук на цивилизацию",
    "Доступно только · когда Научная Победа включена"
   ]
  },
  "SS Engine": {
   "name": "SS Engine",
   "unitType": "Civilian",
   "movement": 2,
   "cost": 750,
   "requiredTech": "Particle Physics",
   "requiredResource": "Aluminum",
   "uniques": [
    "Spaceship part",
    "Cannot be purchased",
    "Only available <if [Apollo Program] is constructed>",
    "Uncapturable",
    "Can be added to [The Spaceship] in the Capital",
    "Limited to [1] per Civilization",
    "Only available <when [Scientific] Victory is enabled>"
   ],
   "ru": "Двигатель КК",
   "notes": [
    "Часть космического корабля",
    "Нельзя купить",
    "Доступно только · если имеется: Программа \"Аполлон\"",
    "Нельзя захватить",
    "Может быть вставлен в Космический корабль в столице",
    "До 1 штук на цивилизацию",
    "Доступно только · когда Научная Победа включена"
   ]
  },
  "SS Stasis Chamber": {
   "name": "SS Stasis Chamber",
   "unitType": "Civilian",
   "movement": 2,
   "cost": 750,
   "requiredTech": "Nanotechnology",
   "requiredResource": "Aluminum",
   "uniques": [
    "Spaceship part",
    "Cannot be purchased",
    "Only available <if [Apollo Program] is constructed>",
    "Uncapturable",
    "Can be added to [The Spaceship] in the Capital",
    "Limited to [1] per Civilization",
    "Only available <when [Scientific] Victory is enabled>"
   ],
   "ru": "Система анабиоза КК",
   "notes": [
    "Часть космического корабля",
    "Нельзя купить",
    "Доступно только · если имеется: Программа \"Аполлон\"",
    "Нельзя захватить",
    "Может быть вставлен в Космический корабль в столице",
    "До 1 штук на цивилизацию",
    "Доступно только · когда Научная Победа включена"
   ]
  }
 },
 "types": {
  "Civilian": {
   "name": "Civilian",
   "movementType": "Land",
   "ru": "Мирный"
  },
  "Sword": {
   "name": "Sword",
   "movementType": "Land",
   "ru": "Меч"
  },
  "Gunpowder": {
   "name": "Gunpowder",
   "movementType": "Land",
   "ru": "Порох"
  },
  "Archery": {
   "name": "Archery",
   "movementType": "Land",
   "ru": "Стрельба из лука"
  },
  "Ranged Gunpowder": {
   "name": "Ranged Gunpowder",
   "movementType": "Land",
   "ru": "Порох (дальний бой)"
  },
  "Scout": {
   "name": "Scout",
   "movementType": "Land",
   "ru": "Разведчик"
  },
  "Mounted": {
   "name": "Mounted",
   "movementType": "Land",
   "ru": "Конница"
  },
  "Armored": {
   "name": "Armored",
   "movementType": "Land",
   "ru": "Бронированный"
  },
  "Siege": {
   "name": "Siege",
   "movementType": "Land",
   "ru": "Осадный"
  },
  "Civilian Water": {
   "name": "Civilian Water",
   "movementType": "Water",
   "ru": "Гражданские воды"
  },
  "Melee Water": {
   "name": "Melee Water",
   "movementType": "Water",
   "ru": "Судно ближнего боя"
  },
  "Ranged Water": {
   "name": "Ranged Water",
   "movementType": "Water",
   "ru": "Судно дальнего боя"
  },
  "Submarine": {
   "name": "Submarine",
   "movementType": "Water",
   "uniques": [
    "Can enter ice tiles",
    "Invisible to non-adjacent units",
    "Can see invisible [Submarine] units"
   ],
   "ru": "Подлодка"
  },
  "Aircraft Carrier": {
   "name": "Aircraft Carrier",
   "movementType": "Water",
   "ru": "Авианосец"
  },
  "Fighter": {
   "name": "Fighter",
   "movementType": "Air",
   "uniques": [
    "Aircraft",
    "[+4] Sight",
    "Can see over obstacles",
    "Can perform Air Sweep"
   ],
   "ru": "Истребитель"
  },
  "Bomber": {
   "name": "Bomber",
   "movementType": "Air",
   "uniques": [
    "Aircraft"
   ],
   "ru": "Бомбардировщик"
  },
  "Atomic Bomber": {
   "name": "Atomic Bomber",
   "movementType": "Air",
   "uniques": [
    "Aircraft"
   ],
   "ru": "Атомный бомбардировщик"
  },
  "Missile": {
   "name": "Missile",
   "movementType": "Air",
   "uniques": [
    "Self-destructs when attacking",
    "Cannot be intercepted"
   ],
   "ru": "Ракета"
  },
  "Helicopter": {
   "name": "Helicopter",
   "movementType": "Land",
   "uniques": [
    "Can pass through impassable tiles"
   ],
   "ru": "Вертолет"
  },
  "Melee": {
   "name": "Melee",
   "movementType": "Land",
   "ru": "Ближнебойный"
  },
  "Ranged": {
   "name": "Ranged",
   "movementType": "Land",
   "ru": "Дальнобойный"
  },
  "WaterCivilian": {
   "name": "WaterCivilian",
   "movementType": "Water",
   "ru": "Гражданское судно"
  },
  "WaterMelee": {
   "name": "WaterMelee",
   "movementType": "Water",
   "ru": "Судно ближнего боя"
  },
  "WaterRanged": {
   "name": "WaterRanged",
   "movementType": "Water",
   "ru": "Судно дальнего боя"
  },
  "WaterSubmarine": {
   "name": "WaterSubmarine",
   "movementType": "Water",
   "ru": "Подлодка"
  },
  "WaterAircraftCarrier": {
   "name": "WaterAircraftCarrier",
   "movementType": "Water",
   "ru": "Авианосец"
  },
  "AtomicBomber": {
   "name": "AtomicBomber",
   "movementType": "Air",
   "ru": "Атомный бомбардировщик"
  }
 },
 "improvements": {
  "Farm": {
   "name": "Farm",
   "terrainsCanBeBuiltOn": [
    "Plains",
    "Grassland",
    "Desert",
    "Flood plains"
   ],
   "food": 1,
   "turnsToBuild": 7,
   "techRequired": "Agriculture",
   "uniques": [
    "Can also be built on tiles adjacent to fresh water",
    "[+1 Food] from [Fresh water] tiles <after discovering [Civil Service]>",
    "[+1 Food] from [non-fresh water] tiles <after discovering [Fertilizer]>",
    "Pillaging this improvement yields approximately [+18 Gold]"
   ],
   "ru": "Ферма",
   "notes": [
    "Также можно построить на клетках, прилегающих к пресной воде",
    "+1 пищи от клеток Пресная вода · после исследования: Госслужба",
    "+1 пищи от клеток Солёная вода · после исследования: Удобрения",
    "Разграбление этого улучшения принесет примерно +18 золота"
   ]
  },
  "Lumber mill": {
   "name": "Lumber mill",
   "terrainsCanBeBuiltOn": [
    "Forest"
   ],
   "production": 1,
   "turnsToBuild": 7,
   "techRequired": "Construction",
   "uniques": [
    "[+1 Production] <after discovering [Scientific Theory]>",
    "Pillaging this improvement yields approximately [+10 Gold]"
   ],
   "ru": "Лесопилка",
   "notes": [
    "+1 производства · после исследования: Научная теория",
    "Разграбление этого улучшения принесет примерно +10 золота"
   ]
  },
  "Mine": {
   "name": "Mine",
   "terrainsCanBeBuiltOn": [
    "Hill"
   ],
   "production": 1,
   "turnsToBuild": 7,
   "techRequired": "Mining",
   "uniques": [
    "[+1 Production] <after discovering [Chemistry]>",
    "Pillaging this improvement yields approximately [+20 Gold]"
   ],
   "ru": "Рудник",
   "notes": [
    "+1 производства · после исследования: Химия",
    "Разграбление этого улучшения принесет примерно +20 золота"
   ]
  },
  "Trading post": {
   "name": "Trading post",
   "terrainsCanBeBuiltOn": [
    "Plains",
    "Grassland",
    "Desert",
    "Hill",
    "Tundra",
    "Forest",
    "Jungle",
    "Flood plains"
   ],
   "gold": 1,
   "turnsToBuild": 7,
   "techRequired": "Guilds",
   "uniques": [
    "[+1 Gold] <after discovering [Economics]>",
    "Pillaging this improvement yields approximately [+20 Gold]"
   ],
   "ru": "Торговый пост",
   "notes": [
    "+1 золота · после исследования: Экономика",
    "Разграбление этого улучшения принесет примерно +20 золота"
   ]
  },
  "Camp": {
   "name": "Camp",
   "turnsToBuild": 7,
   "techRequired": "Trapping",
   "uniques": [
    "Does not need removal of [Forest]",
    "Does not need removal of [Jungle]",
    "[+1 Gold] <after discovering [Economics]>",
    "Can only be built to improve a resource",
    "Pillaging this improvement yields approximately [+10 Gold]"
   ],
   "ru": "Лагерь",
   "notes": [
    "Не требует удаления: Лес",
    "Не требует удаления: Джунгли",
    "+1 золота · после исследования: Экономика",
    "Можно построить только для улучшения ресурса",
    "Разграбление этого улучшения принесет примерно +10 золота"
   ]
  },
  "Oil well": {
   "name": "Oil well",
   "turnsToBuild": 9,
   "techRequired": "Biology",
   "uniques": [
    "Can only be built to improve a resource",
    "Cannot be built on [Water] tiles",
    "Pillaging this improvement yields approximately [+20 Gold]"
   ],
   "ru": "Нефтяная скважина",
   "notes": [
    "Можно построить только для улучшения ресурса",
    "Нельзя построить на клетках Морские",
    "Разграбление этого улучшения принесет примерно +20 золота"
   ]
  },
  "Offshore Platform": {
   "name": "Offshore Platform",
   "turnsToBuild": 1,
   "techRequired": "Refrigeration",
   "uniques": [
    "Can only be built to improve a resource",
    "Can only be built on [Water] tiles",
    "Pillaging this improvement yields approximately [+20 Gold]"
   ],
   "ru": "Нефтяная платформа",
   "notes": [
    "Можно построить только для улучшения ресурса",
    "Можно построить только на клетках Морские",
    "Разграбление этого улучшения принесет примерно +20 золота"
   ]
  },
  "Pasture": {
   "name": "Pasture",
   "turnsToBuild": 8,
   "techRequired": "Animal Husbandry",
   "uniques": [
    "[+1 Food] <after discovering [Fertilizer]>",
    "Can only be built to improve a resource",
    "Pillaging this improvement yields approximately [+10 Gold]"
   ],
   "ru": "Выгон",
   "notes": [
    "+1 пищи · после исследования: Удобрения",
    "Можно построить только для улучшения ресурса",
    "Разграбление этого улучшения принесет примерно +10 золота"
   ]
  },
  "Plantation": {
   "name": "Plantation",
   "turnsToBuild": 6,
   "gold": 1,
   "techRequired": "Calendar",
   "uniques": [
    "[+1 Food] <after discovering [Fertilizer]>",
    "Can only be built to improve a resource",
    "Pillaging this improvement yields approximately [+10 Gold]"
   ],
   "ru": "Плантация",
   "notes": [
    "+1 пищи · после исследования: Удобрения",
    "Можно построить только для улучшения ресурса",
    "Разграбление этого улучшения принесет примерно +10 золота"
   ]
  },
  "Quarry": {
   "name": "Quarry",
   "turnsToBuild": 8,
   "techRequired": "Masonry",
   "uniques": [
    "[+1 Production] <after discovering [Chemistry]>",
    "Can only be built to improve a resource",
    "Pillaging this improvement yields approximately [+20 Gold]"
   ],
   "ru": "Каменоломня",
   "notes": [
    "+1 производства · после исследования: Химия",
    "Можно построить только для улучшения ресурса",
    "Разграбление этого улучшения принесет примерно +20 золота"
   ]
  },
  "Fishing Boats": {
   "name": "Fishing Boats",
   "turnsToBuild": 1,
   "terrainsCanBeBuiltOn": [
    "Coast"
   ],
   "food": 1,
   "techRequired": "Sailing",
   "uniques": [
    "[+1 Gold] <after discovering [Compass]>",
    "Can only be built to improve a resource",
    "Pillaging this improvement yields approximately [+10 Gold]"
   ],
   "ru": "Рыбацкие лодки",
   "notes": [
    "+1 золота · после исследования: Компас",
    "Можно построить только для улучшения ресурса",
    "Разграбление этого улучшения принесет примерно +10 золота"
   ]
  },
  "Fort": {
   "name": "Fort",
   "terrainsCanBeBuiltOn": [
    "Plains",
    "Grassland",
    "Desert",
    "Hill",
    "Tundra",
    "Snow",
    "Forest",
    "Jungle"
   ],
   "turnsToBuild": 6,
   "techRequired": "Engineering",
   "uniques": [
    "Can be built outside your borders",
    "Gives a defensive bonus of [50]%"
   ],
   "ru": "Форт",
   "notes": [
    "Можно построить за пределами ваших границ",
    "Увеличивает защиту юнита на 50%"
   ]
  },
  "Road": {
   "name": "Road",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "turnsToBuild": 4,
   "techRequired": "The Wheel",
   "uniques": [
    "Can be built outside your borders",
    "Costs [1] [Gold] per turn"
   ],
   "ru": "Дорога",
   "notes": [
    "Можно построить за пределами ваших границ",
    "Стоит 1 Золото за ход"
   ]
  },
  "Railroad": {
   "name": "Railroad",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "turnsToBuild": 4,
   "techRequired": "Railroads",
   "uniques": [
    "Can be built outside your borders",
    "Costs [2] [Gold] per turn"
   ],
   "ru": "Железная дорога",
   "notes": [
    "Можно построить за пределами ваших границ",
    "Стоит 2 Золото за ход"
   ]
  },
  "Remove Forest": {
   "name": "Remove Forest",
   "turnsToBuild": 4,
   "techRequired": "Mining",
   "uniques": [
    "Can be built outside your borders",
    "Excluded from map editor"
   ],
   "ru": "Вырубить лес",
   "notes": [
    "Можно построить за пределами ваших границ"
   ]
  },
  "Remove Jungle": {
   "name": "Remove Jungle",
   "turnsToBuild": 7,
   "techRequired": "Bronze Working",
   "uniques": [
    "Can be built outside your borders",
    "Excluded from map editor"
   ],
   "ru": "Вырубить джунгли",
   "notes": [
    "Можно построить за пределами ваших границ"
   ]
  },
  "Remove Fallout": {
   "name": "Remove Fallout",
   "turnsToBuild": 2,
   "uniques": [
    "Can be built outside your borders",
    "Excluded from map editor"
   ],
   "ru": "Убрать пустошь",
   "notes": [
    "Можно построить за пределами ваших границ"
   ]
  },
  "Remove Marsh": {
   "name": "Remove Marsh",
   "turnsToBuild": 6,
   "techRequired": "Masonry",
   "uniques": [
    "Can be built outside your borders",
    "Excluded from map editor"
   ],
   "ru": "Осушить болото",
   "notes": [
    "Можно построить за пределами ваших границ"
   ]
  },
  "Remove Road": {
   "name": "Remove Road",
   "turnsToBuild": 2,
   "uniques": [
    "Can be built outside your borders",
    "Excluded from map editor"
   ],
   "ru": "Убрать дорогу",
   "notes": [
    "Можно построить за пределами ваших границ"
   ]
  },
  "Remove Railroad": {
   "name": "Remove Railroad",
   "turnsToBuild": 2,
   "uniques": [
    "Can be built outside your borders",
    "Excluded from map editor"
   ],
   "ru": "Убрать железную дорогу",
   "notes": [
    "Можно построить за пределами ваших границ"
   ]
  },
  "Cancel improvement order": {
   "name": "Cancel improvement order",
   "uniques": [
    "Can be built outside your borders",
    "Excluded from map editor"
   ],
   "ru": "Отменить улучшение",
   "notes": [
    "Можно построить за пределами ваших границ"
   ]
  },
  "Repair": {
   "name": "Repair",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "turnsToBuild": 2,
   "uniques": [
    "Unbuildable",
    "Excluded from map editor"
   ],
   "ru": "Починить",
   "notes": [
    "Нельзя построить"
   ]
  },
  "Academy": {
   "name": "Academy",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "science": 8,
   "uniques": [
    "Great Improvement",
    "[+2 Science] <after discovering [Scientific Theory]>",
    "[+2 Science] <after discovering [Atomic Theory]>",
    "Removes removable features when built",
    "Will not be replaced by automated units",
    "Pillaging this improvement yields approximately [+20 Gold]"
   ],
   "ru": "Академия",
   "notes": [
    "Великое улучшение",
    "+2 науки · после исследования: Научная теория",
    "+2 науки · после исследования: Атомная теория",
    "Убирает очищаемые особенности при постройке",
    "Не будет заменён автоматизированными юнитами",
    "Разграбление этого улучшения принесет примерно +20 золота"
   ]
  },
  "Landmark": {
   "name": "Landmark",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "culture": 6,
   "uniques": [
    "Great Improvement",
    "Removes removable features when built",
    "Will not be replaced by automated units",
    "Pillaging this improvement yields approximately [+20 Gold]"
   ],
   "ru": "Памятник",
   "notes": [
    "Великое улучшение",
    "Убирает очищаемые особенности при постройке",
    "Не будет заменён автоматизированными юнитами",
    "Разграбление этого улучшения принесет примерно +20 золота"
   ]
  },
  "Manufactory": {
   "name": "Manufactory",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "production": 4,
   "uniques": [
    "Great Improvement",
    "[+1 Production] <after discovering [Chemistry]>",
    "Will not be replaced by automated units",
    "Removes removable features when built",
    "Pillaging this improvement yields approximately [+20 Gold]"
   ],
   "ru": "Мануфактура",
   "notes": [
    "Великое улучшение",
    "+1 производства · после исследования: Химия",
    "Не будет заменён автоматизированными юнитами",
    "Убирает очищаемые особенности при постройке",
    "Разграбление этого улучшения принесет примерно +20 золота"
   ]
  },
  "Customs house": {
   "name": "Customs house",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "gold": 4,
   "uniques": [
    "Great Improvement",
    "[+1 Gold] <after discovering [Economics]>",
    "Removes removable features when built",
    "Will not be replaced by automated units",
    "Pillaging this improvement yields approximately [+20 Gold]"
   ],
   "ru": "Таможня",
   "notes": [
    "Великое улучшение",
    "+1 золота · после исследования: Экономика",
    "Убирает очищаемые особенности при постройке",
    "Не будет заменён автоматизированными юнитами",
    "Разграбление этого улучшения принесет примерно +20 золота"
   ]
  },
  "Holy site": {
   "name": "Holy site",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "faith": 6,
   "uniques": [
    "Great Improvement",
    "Removes removable features when built",
    "Will not be replaced by automated units",
    "Pillaging this improvement yields approximately [+20 Gold]"
   ],
   "ru": "Святыня",
   "notes": [
    "Великое улучшение",
    "Убирает очищаемые особенности при постройке",
    "Не будет заменён автоматизированными юнитами",
    "Разграбление этого улучшения принесет примерно +20 золота"
   ]
  },
  "Citadel": {
   "name": "Citadel",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "uniques": [
    "Great Improvement",
    "Gives a defensive bonus of [100]%",
    "Adjacent enemy units ending their turn take [30] damage",
    "Can be built just outside your borders",
    "Gain control over [all] tiles in a [1]-tile radius",
    "Removes removable features when built",
    "Will not be replaced by automated units"
   ],
   "ru": "Цитадель",
   "notes": [
    "Великое улучшение",
    "Увеличивает защиту юнита на 100%",
    "Соседние вражеские юниты получают 30 урона",
    "Можно построить за пределами ваших границ",
    "Даёт контроль над клетками все в радиусе 1 клеток",
    "Убирает очищаемые особенности при постройке",
    "Не будет заменён автоматизированными юнитами"
   ]
  },
  "Moai": {
   "name": "Moai",
   "uniqueTo": "Polynesia",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "culture": 1,
   "turnsToBuild": 4,
   "uniques": [
    "Can only be built on [Coastal] tiles",
    "[+1 Culture] for each adjacent [Moai]",
    "[+1 Gold] <after discovering [Flight]>",
    "Pillaging this improvement yields approximately [+10 Gold]"
   ],
   "techRequired": "Construction",
   "ru": "Статуя Моаи",
   "notes": [
    "Можно построить только на клетках Прибрежные",
    "+1 культуры за каждую соседнюю клетку Статуя Моаи",
    "+1 золота · после исследования: Авиация",
    "Разграбление этого улучшения принесет примерно +10 золота"
   ]
  },
  "Terrace farm": {
   "name": "Terrace farm",
   "uniqueTo": "Inca",
   "terrainsCanBeBuiltOn": [
    "Hill"
   ],
   "food": 1,
   "turnsToBuild": 7,
   "uniques": [
    "Cannot be built on [Bonus resource] tiles",
    "[+1 Food] for each adjacent [Mountain]",
    "[+1 Food] from [Fresh water] tiles <after discovering [Civil Service]>",
    "[+1 Food] from [non-fresh water] tiles <after discovering [Fertilizer]>",
    "Pillaging this improvement yields approximately [+18 Gold]"
   ],
   "techRequired": "Construction",
   "ru": "Террасная ферма",
   "notes": [
    "Нельзя построить на клетках Бонусный ресурс",
    "+1 пищи за каждую соседнюю клетку Гора",
    "+1 пищи от клеток Пресная вода · после исследования: Госслужба",
    "+1 пищи от клеток Солёная вода · после исследования: Удобрения",
    "Разграбление этого улучшения принесет примерно +18 золота"
   ]
  },
  "Polder": {
   "name": "Polder",
   "uniqueTo": "The Netherlands",
   "food": 3,
   "terrainsCanBeBuiltOn": [
    "Marsh",
    "Flood plains"
   ],
   "turnsToBuild": 7,
   "uniques": [
    "[+1 Production, +2 Gold] <after discovering [Economics]>",
    "Pillaging this improvement yields approximately [+18 Gold]"
   ],
   "techRequired": "Guilds",
   "ru": "Польдер",
   "notes": [
    "+1 производства, +2 золота · после исследования: Экономика",
    "Разграбление этого улучшения принесет примерно +18 золота"
   ]
  },
  "Ancient ruins": {
   "name": "Ancient ruins",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "uniques": [
    "Unpillagable",
    "Provides a random bonus when entered",
    "Unbuildable",
    "Does not need removal of [Forest]",
    "Does not need removal of [Jungle]"
   ],
   "ru": "Древние руины",
   "notes": [
    "Нельзя разграбить",
    "Предоставляет случайный бонус при заходе",
    "Нельзя построить",
    "Не требует удаления: Лес",
    "Не требует удаления: Джунгли"
   ]
  },
  "City ruins": {
   "name": "City ruins",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "uniques": [
    "Unpillagable",
    "Unbuildable"
   ],
   "ru": "Руины города",
   "notes": [
    "Нельзя разграбить",
    "Нельзя построить"
   ]
  },
  "City center": {
   "name": "City center",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "uniques": [
    "Ensures a minimum tile yield of [+2 Food, +1 Production]",
    "Unpillagable",
    "Irremovable",
    "Unbuildable",
    "Excluded from map editor"
   ],
   "ru": "Центр города",
   "notes": [
    "Гарантирует минимальный доход +2 пищи, +1 производства с клетки",
    "Нельзя разграбить",
    "Нельзя удалить",
    "Нельзя построить"
   ]
  },
  "Barbarian encampment": {
   "name": "Barbarian encampment",
   "terrainsCanBeBuiltOn": [
    "Land"
   ],
   "uniques": [
    "Unpillagable",
    "Unbuildable",
    "Excluded from map editor",
    "Marks a barbarian camp"
   ],
   "ru": "Лагерь варваров",
   "notes": [
    "Нельзя разграбить",
    "Нельзя построить"
   ]
  }
 },
 "resources": {
  "Cattle": {
   "name": "Cattle",
   "resourceType": "Bonus",
   "terrainsCanBeFoundOn": [
    "Grassland"
   ],
   "food": 1,
   "improvement": "Pasture",
   "improvementStats": {
    "production": 1
   },
   "uniques": [
    "Generated on every [18] tiles <in [{Featureless} {Grassland}] tiles>",
    "Generated on every [22] tiles <in [{Featureless} {Grassland}] tiles> <in [Hill] Regions>"
   ],
   "ru": "Скот"
  },
  "Sheep": {
   "name": "Sheep",
   "resourceType": "Bonus",
   "terrainsCanBeFoundOn": [
    "Hill"
   ],
   "food": 1,
   "improvement": "Pasture",
   "improvementStats": {
    "food": 1
   },
   "uniques": [
    "Generated on every [13] tiles <in [Hill] tiles> <in tiles without [Forest]> <in tiles without [Jungle]>",
    "Generated on every [10] tiles <in [Hill] tiles> <in tiles without [Forest]> <in tiles without [Jungle]> <in tiles without [Fresh Water]> <in [Hill] Regions>"
   ],
   "ru": "Овцы"
  },
  "Deer": {
   "name": "Deer",
   "resourceType": "Bonus",
   "terrainsCanBeFoundOn": [
    "Forest",
    "Tundra"
   ],
   "food": 1,
   "improvement": "Camp",
   "improvementStats": {
    "production": 1
   },
   "uniques": [
    "Generated on every [8] tiles <in [{Tundra} {Forest}] tiles>",
    "Generated on every [12] tiles <in [{Featureless} {Tundra}] tiles>",
    "Generated on every [25] tiles <in [{Plains} {Forest}] tiles> <in tiles without [Hill]>",
    "Generated on every [25] tiles <in [{Grassland} {Forest}] tiles> <in tiles without [Hill]>",
    "Generated on every [16] tiles <in [{Featureless} {Tundra}] tiles> <in [Hill] Regions>",
    "Generated on every [28] tiles <in [Forest] tiles> <in [Hill] Regions>"
   ],
   "ru": "Олени"
  },
  "Bananas": {
   "name": "Bananas",
   "resourceType": "Bonus",
   "terrainsCanBeFoundOn": [
    "Jungle"
   ],
   "food": 1,
   "improvement": "Plantation",
   "improvementStats": {
    "food": 2,
    "production": -1,
    "gold": -1
   },
   "uniques": [
    "Generated on every [14] tiles <in [Jungle] tiles>",
    "Generated on every [16] tiles <in [Jungle] tiles> <in [Hill] Regions>"
   ],
   "ru": "Бананы"
  },
  "Wheat": {
   "name": "Wheat",
   "resourceType": "Bonus",
   "terrainsCanBeFoundOn": [
    "Plains",
    "Flood plains",
    "Desert"
   ],
   "food": 1,
   "improvement": "Farm",
   "uniques": [
    "Generated on every [27] tiles <in [{Featureless} {Plains}] tiles>",
    "Generated on every [10] tiles <in [{Desert} {Fresh Water}] tiles> <in tiles without [Hill]>",
    "Generated on every [20] tiles <in [{Featureless} {Plains}] tiles> <in [Hill] Regions>",
    "Generated on every [20] tiles <in [{Fresh Water} {Desert}] tiles> <in tiles without [Hill]> <in [Hill] Regions>"
   ],
   "ru": "Пшеница"
  },
  "Stone": {
   "name": "Stone",
   "resourceType": "Bonus",
   "terrainsCanBeFoundOn": [
    "Grassland",
    "Desert",
    "Tundra"
   ],
   "production": 1,
   "improvement": "Quarry",
   "improvementStats": {
    "production": 1
   },
   "uniques": [
    "Generated on every [20] tiles <in [{Featureless} {Grassland}] tiles> <in tiles without [Fresh Water]>",
    "Generated on every [15] tiles <in [{Featureless} {Tundra}] tiles>",
    "Generated on every [19] tiles <in [{Featureless} {Desert}] tiles>"
   ],
   "ru": "Камень"
  },
  "Fish": {
   "name": "Fish",
   "resourceType": "Bonus",
   "terrainsCanBeFoundOn": [
    "Coast"
   ],
   "food": 1,
   "improvement": "Fishing Boats",
   "uniques": [
    "Generated on every [10] tiles <in [{Featureless} {Coast}] tiles>"
   ],
   "ru": "Рыба"
  },
  "Horses": {
   "name": "Horses",
   "resourceType": "Strategic",
   "revealedBy": "Animal Husbandry",
   "terrainsCanBeFoundOn": [
    "Plains",
    "Grassland",
    "Hill"
   ],
   "production": 1,
   "improvement": "Pasture",
   "improvementStats": {
    "production": 1
   },
   "uniques": [
    "Guaranteed with Strategic Balance resource option",
    "Generated with weight [100] <in [{Featureless} {Grassland}] tiles>",
    "Generated with weight [100] <in [{Featureless} {Plains}] tiles>",
    "Minor deposits generated with weight [10] <in [{Grassland} {Hill}] tiles> <in tiles without [Forest]> <in tiles without [Jungle]>",
    "Minor deposits generated with weight [10] <in [{Plains} {Hill}] tiles> <in tiles without [Forest]> <in tiles without [Jungle]>",
    "Minor deposits generated with weight [100] <in [{Featureless} {Grassland}] tiles> <in [Fresh Water] tiles>",
    "Minor deposits generated with weight [20] <in [{Featureless} {Grassland}] tiles> <in tiles without [Fresh Water]>",
    "Minor deposits generated with weight [30] <in [{Featureless} {Plains}] tiles>"
   ],
   "majorDepositAmount": {
    "sparse": 4,
    "default": 4,
    "abundant": 6
   },
   "minorDepositAmount": {
    "sparse": 1,
    "default": 2,
    "abundant": 3
   },
   "ru": "Лошади"
  },
  "Iron": {
   "name": "Iron",
   "resourceType": "Strategic",
   "revealedBy": "Iron Working",
   "terrainsCanBeFoundOn": [
    "Grassland",
    "Plains",
    "Desert",
    "Tundra",
    "Snow",
    "Hill",
    "Marsh"
   ],
   "production": 1,
   "improvement": "Mine",
   "uniques": [
    "Guaranteed with Strategic Balance resource option",
    "Generated with weight [45] <in [{Featureless} {Tundra}] tiles>",
    "Generated with weight [25] <in [{Featureless} {Snow}] tiles>",
    "Generated with weight [35] <in [{Featureless} {Desert}] tiles>",
    "Generated with weight [26] <in [Hill] tiles>",
    "Minor deposits generated with weight [10] <in [Marsh] tiles> <in tiles without [Hill]>",
    "Minor deposits generated with weight [10] <in [{Jungle} {Hill}] tiles>",
    "Minor deposits generated with weight [20] <in [Forest] tiles>",
    "Minor deposits generated with weight [20] <in [Hill] tiles> <in tiles without [Forest]> <in tiles without [Jungle]>",
    "Minor deposits generated with weight [30] <in [{Featureless} {Grassland}] tiles> <in tiles without [Fresh Water]>",
    "Minor deposits generated with weight [20] <in [{Featureless} {Plains}] tiles>",
    "Minor deposits generated with weight [10] <in [{Featureless} {Desert}] tiles>",
    "Minor deposits generated with weight [10] <in [{Featureless} {Tundra}] tiles>",
    "Minor deposits generated with weight [10] <in [{Featureless} {Snow}] tiles>"
   ],
   "majorDepositAmount": {
    "sparse": 4,
    "default": 6,
    "abundant": 9
   },
   "minorDepositAmount": {
    "sparse": 1,
    "default": 2,
    "abundant": 3
   },
   "ru": "Железо"
  },
  "Coal": {
   "name": "Coal",
   "resourceType": "Strategic",
   "revealedBy": "Industrialization",
   "terrainsCanBeFoundOn": [
    "Grassland",
    "Plains",
    "Hill",
    "Jungle",
    "Forest",
    "Marsh"
   ],
   "production": 1,
   "improvement": "Mine",
   "improvementStats": {
    "production": 1
   },
   "uniques": [
    "Generated with weight [35] <in [Hill] tiles>",
    "Generated with weight [30] <in [Jungle] tiles> <in tiles without [Hill]>",
    "Generated with weight [30] <in [Forest] tiles> <in tiles without [Hill]>",
    "Minor deposits generated with weight [10] <in [Marsh] tiles> <in tiles without [Hill]>",
    "Minor deposits generated with weight [10] <in [Jungle] tiles>",
    "Minor deposits generated with weight [10] <in [Forest] tiles>",
    "Minor deposits generated with weight [20] <in [{Grassland} {Hill}] tiles>",
    "Minor deposits generated with weight [20] <in [{Plains} {Hill}] tiles>",
    "Minor deposits generated with weight [30] <in [{Desert} {Hill}] tiles>",
    "Minor deposits generated with weight [30] <in [{Tundra} {Hill}] tiles>",
    "Minor deposits generated with weight [30] <in [{Snow} {Hill}] tiles>"
   ],
   "majorDepositAmount": {
    "sparse": 5,
    "default": 7,
    "abundant": 10
   },
   "minorDepositAmount": {
    "sparse": 2,
    "default": 3,
    "abundant": 3
   },
   "ru": "Уголь"
  },
  "Oil": {
   "name": "Oil",
   "resourceType": "Strategic",
   "revealedBy": "Biology",
   "terrainsCanBeFoundOn": [
    "Desert",
    "Coast",
    "Tundra",
    "Snow",
    "Marsh",
    "Jungle"
   ],
   "production": 1,
   "improvedBy": [
    "Oil well",
    "Offshore Platform"
   ],
   "improvementStats": {
    "production": 3
   },
   "uniques": [
    "Deposits in [Coast] tiles always provide [4] resources",
    "Guaranteed with Strategic Balance resource option",
    "Generated with weight [65] <in [Marsh] tiles> <in tiles without [Hill]>",
    "Generated with weight [40] <in [{Featureless} {Tundra}] tiles>",
    "Generated with weight [60] <in [{Featureless} {Snow}] tiles>",
    "Generated with weight [65] <in [{Featureless} {Desert}] tiles>",
    "Generated with weight [100] <in [{Featureless} {Coast}] tiles>",
    "Minor deposits generated with weight [20] <in [Marsh] tiles> <in tiles without [Hill]>",
    "Minor deposits generated with weight [10] <in [Jungle] tiles> <in tiles without [Hill]>",
    "Minor deposits generated with weight [10] <in [{Featureless} {Desert}] tiles>",
    "Minor deposits generated with weight [20] <in [{Featureless} {Tundra}] tiles>",
    "Minor deposits generated with weight [20] <in [{Featureless} {Snow}] tiles>"
   ],
   "majorDepositAmount": {
    "sparse": 5,
    "default": 7,
    "abundant": 9
   },
   "minorDepositAmount": {
    "sparse": 2,
    "default": 3,
    "abundant": 3
   },
   "ru": "Нефть"
  },
  "Aluminum": {
   "name": "Aluminum",
   "resourceType": "Strategic",
   "revealedBy": "Electricity",
   "terrainsCanBeFoundOn": [
    "Desert",
    "Tundra",
    "Hill",
    "Snow",
    "Jungle"
   ],
   "production": 1,
   "improvement": "Mine",
   "improvementStats": {
    "production": 1
   },
   "uniques": [
    "Generated with weight [15] <in [{Featureless} {Tundra}] tiles>",
    "Generated with weight [15] <in [{Featureless} {Snow}] tiles>",
    "Generated with weight [39] <in [Hill] tiles>",
    "Minor deposits generated with weight [20] <in [Jungle] tiles>",
    "Minor deposits generated with weight [10] <in [{Featureless} {Desert}] tiles>"
   ],
   "majorDepositAmount": {
    "sparse": 5,
    "default": 8,
    "abundant": 10
   },
   "minorDepositAmount": {
    "sparse": 2,
    "default": 3,
    "abundant": 3
   },
   "ru": "Алюминий"
  },
  "Uranium": {
   "name": "Uranium",
   "resourceType": "Strategic",
   "revealedBy": "Atomic Theory",
   "terrainsCanBeFoundOn": [
    "Marsh",
    "Jungle",
    "Forest",
    "Tundra",
    "Snow"
   ],
   "production": 1,
   "improvement": "Mine",
   "improvementStats": {
    "production": 1
   },
   "uniques": [
    "Generated with weight [35] <in [Marsh] tiles> <in tiles without [Hill]>",
    "Generated with weight [70] <in [Jungle] tiles> <in tiles without [Hill]>",
    "Generated with weight [70] <in [Forest] tiles> <in tiles without [Hill]>",
    "Minor deposits generated with weight [10] <in [Forest] tiles>",
    "Minor deposits generated with weight [10] <in [{Featureless} {Tundra}] tiles>",
    "Minor deposits generated with weight [10] <in [{Featureless} {Snow}] tiles>"
   ],
   "majorDepositAmount": {
    "sparse": 2,
    "default": 4,
    "abundant": 4
   },
   "minorDepositAmount": {
    "sparse": 1,
    "default": 2,
    "abundant": 3
   },
   "ru": "Уран"
  },
  "Furs": {
   "name": "Furs",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Forest",
    "Tundra"
   ],
   "gold": 2,
   "improvement": "Camp",
   "improvementStats": {
    "gold": 1
   },
   "uniques": [
    "Generated with weight [40] <in [Tundra] Regions>",
    "Generated with weight [10] <in [Forest] Regions>",
    "Generated near City States with weight [15]"
   ],
   "ru": "Меха"
  },
  "Cotton": {
   "name": "Cotton",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Grassland",
    "Flood plains"
   ],
   "gold": 2,
   "improvement": "Plantation",
   "uniques": [
    "Generated with weight [15] <in [Desert] Regions>",
    "Generated with weight [30] <in [Grassland] Regions>",
    "Generated with weight [15] <in [Hybrid] Regions>",
    "Generated near City States with weight [10]",
    "Doesn't generate naturally <in [Hill] tiles>"
   ],
   "ru": "Хлопок"
  },
  "Dyes": {
   "name": "Dyes",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Jungle",
    "Forest",
    "Marsh"
   ],
   "gold": 2,
   "improvement": "Plantation",
   "uniques": [
    "Generated with weight [5] <in [Tundra] Regions>",
    "Generated with weight [5] <in [Jungle] Regions>",
    "Generated with weight [30] <in [Forest] Regions>",
    "Generated near City States with weight [10]",
    "Doesn't generate naturally <in [Hill] tiles>"
   ],
   "ru": "Красители"
  },
  "Gems": {
   "name": "Gems",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Jungle",
    "Forest",
    "Hill"
   ],
   "gold": 3,
   "improvement": "Mine",
   "uniques": [
    "Generated with weight [5] <in [Tundra] Regions>",
    "Generated with weight [20] <in [Jungle] Regions>",
    "Generated with weight [15] <in [Hill] Regions>",
    "Generated with weight [5] <in [Grassland] Regions>",
    "Generated with weight [5] <in [Hybrid] Regions>",
    "Generated near City States with weight [10]",
    "Doesn't generate naturally <in [Forest] tiles> <in tiles without [Hill]>"
   ],
   "ru": "Алмазы"
  },
  "Gold Ore": {
   "name": "Gold Ore",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Desert",
    "Hill",
    "Forest",
    "Jungle"
   ],
   "gold": 2,
   "improvement": "Mine",
   "uniques": [
    "Generated with weight [25] <in [Desert] Regions>",
    "Generated with weight [30] <in [Hill] Regions>",
    "Generated with weight [5] <in [Plains] Regions>",
    "Generated with weight [5] <in [Hybrid] Regions>",
    "Generated near City States with weight [10]",
    "Doesn't generate naturally <in [Forest] tiles> <in tiles without [Hill]>",
    "Doesn't generate naturally <in [Jungle] tiles> <in tiles without [Hill]>"
   ],
   "ru": "Золотая руда"
  },
  "Silver": {
   "name": "Silver",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Hill",
    "Forest",
    "Jungle",
    "Tundra",
    "Grassland"
   ],
   "gold": 2,
   "improvement": "Mine",
   "uniques": [
    "Generated with weight [25] <in [Tundra] Regions>",
    "Generated with weight [30] <in [Hill] Regions>",
    "Generated with weight [20] <in [Grassland] Regions>",
    "Generated with weight [10] <in [Hybrid] Regions>",
    "Generated near City States with weight [10]",
    "Doesn't generate naturally <in [Forest] tiles> <in tiles without [Hill]>",
    "Doesn't generate naturally <in [Jungle] tiles> <in tiles without [Hill]>",
    "Doesn't generate naturally <in [{Tundra} {Hill}] tiles>",
    "Doesn't generate naturally <in [{Grassland} {Fresh Water}] tiles>",
    "Doesn't generate naturally <in [{Grassland} {Hill}] tiles>"
   ],
   "ru": "Серебро"
  },
  "Incense": {
   "name": "Incense",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Plains",
    "Desert",
    "Flood plains"
   ],
   "gold": 2,
   "improvement": "Plantation",
   "uniques": [
    "Generated with weight [35] <in [Desert] Regions>",
    "Generated with weight [10] <in [Plains] Regions>",
    "Generated with weight [5] <in [Hybrid] Regions>",
    "Generated near City States with weight [15]"
   ],
   "ru": "Благовония"
  },
  "Ivory": {
   "name": "Ivory",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Plains",
    "Grassland"
   ],
   "gold": 2,
   "improvement": "Camp",
   "improvementStats": {
    "gold": 1
   },
   "uniques": [
    "Generated with weight [35] <in [Plains] Regions>",
    "Generated with weight [15] <in [Hybrid] Regions>",
    "Generated near City States with weight [10]",
    "Doesn't generate naturally <in [{Grassland} {Fresh Water}] tiles>"
   ],
   "ru": "Слоновая кость"
  },
  "Silk": {
   "name": "Silk",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Forest",
    "Jungle"
   ],
   "gold": 2,
   "improvement": "Plantation",
   "uniques": [
    "Generated with weight [5] <in [Jungle] Regions>",
    "Generated with weight [30] <in [Forest] Regions>",
    "Generated with weight [5] <in [Hybrid] Regions>",
    "Generated near City States with weight [15]",
    "Doesn't generate naturally <in [Hill] tiles>"
   ],
   "ru": "Шелк"
  },
  "Spices": {
   "name": "Spices",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Jungle",
    "Forest",
    "Marsh"
   ],
   "gold": 2,
   "improvement": "Plantation",
   "uniques": [
    "Generated with weight [30] <in [Jungle] Regions>",
    "Generated with weight [10] <in [Forest] Regions>",
    "Generated with weight [5] <in [Plains] Regions>",
    "Generated with weight [5] <in [Grassland] Regions>",
    "Generated with weight [5] <in [Hybrid] Regions>",
    "Generated near City States with weight [15]",
    "Doesn't generate naturally <in [Hill] tiles>",
    "Doesn't generate naturally <in [{Tundra} {Forest}] tiles>"
   ],
   "ru": "Специи"
  },
  "Wine": {
   "name": "Wine",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Grassland",
    "Plains"
   ],
   "gold": 2,
   "improvement": "Plantation",
   "uniques": [
    "Generated with weight [35] <in [Plains] Regions>",
    "Generated with weight [15] <in [Hybrid] Regions>",
    "Generated near City States with weight [10]"
   ],
   "ru": "Вино"
  },
  "Sugar": {
   "name": "Sugar",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Flood plains",
    "Grassland",
    "Marsh"
   ],
   "gold": 2,
   "improvement": "Plantation",
   "uniques": [
    "Generated with weight [20] <in [Jungle] Regions>",
    "Generated with weight [15] <in [Desert] Regions>",
    "Generated with weight [20] <in [Grassland] Regions>",
    "Generated with weight [5] <in [Hybrid] Regions>",
    "Generated near City States with weight [10]",
    "Doesn't generate naturally <in [Grassland] tiles> <in tiles without [Fresh Water]>"
   ],
   "ru": "Сахар"
  },
  "Marble": {
   "name": "Marble",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Desert",
    "Plains",
    "Hill",
    "Grassland"
   ],
   "gold": 2,
   "improvement": "Quarry",
   "improvementStats": {
    "production": 1
   },
   "uniques": [
    "[+15]% Production when constructing [All] wonders [in this city]",
    "Special placement during map generation",
    "Doesn't generate naturally <in [{Grassland} {Fresh Water}] tiles>"
   ],
   "ru": "Мрамор"
  },
  "Whales": {
   "name": "Whales",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Coast"
   ],
   "food": 1,
   "gold": 1,
   "improvement": "Fishing Boats",
   "uniques": [
    "Generated with weight [35] <in [Tundra] Regions>",
    "Generated with weight [10] <in [Forest] Regions>",
    "Generated with weight [10] <in [Hill] Regions>",
    "Generated with weight [5] <in [Plains] Regions>",
    "Generated with weight [10] <in [Grassland] Regions>",
    "Generated with weight [20] <in [Hybrid] Regions>",
    "Generated near City States with weight [10]"
   ],
   "ru": "Киты"
  },
  "Pearls": {
   "name": "Pearls",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Coast"
   ],
   "gold": 2,
   "improvement": "Fishing Boats",
   "uniques": [
    "Generated with weight [20] <in [Jungle] Regions>",
    "Generated with weight [10] <in [Forest] Regions>",
    "Generated with weight [5] <in [Desert] Regions>",
    "Generated with weight [15] <in [Hill] Regions>",
    "Generated with weight [5] <in [Plains] Regions>",
    "Generated with weight [10] <in [Grassland] Regions>",
    "Generated with weight [20] <in [Hybrid] Regions>",
    "Generated near City States with weight [15]"
   ],
   "ru": "Жемчуг"
  },
  "Jewelry": {
   "name": "Jewelry",
   "resourceType": "Luxury",
   "gold": 2,
   "uniques": [
    "Can only be created by Mercantile City-States"
   ],
   "ru": "Драгоценности"
  },
  "Porcelain": {
   "name": "Porcelain",
   "resourceType": "Luxury",
   "gold": 2,
   "uniques": [
    "Can only be created by Mercantile City-States"
   ],
   "ru": "Фарфор"
  },
  "Citrus": {
   "name": "Citrus",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Jungle",
    "Forest",
    "Flood plains"
   ],
   "food": 1,
   "gold": 1,
   "improvement": "Plantation",
   "uniques": [
    "Generated with weight [35] <in [Jungle] Regions>",
    "Generated with weight [5] <in [Forest] Regions>",
    "Generated with weight [5] <in [Desert] Regions>",
    "Generated with weight [5] <in [Hybrid] Regions>",
    "Generated near City States with weight [15]",
    "Doesn't generate naturally <in [Tundra] tiles>"
   ],
   "ru": "Цитрусы"
  },
  "Copper": {
   "name": "Copper",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Hill",
    "Forest",
    "Jungle",
    "Grassland",
    "Tundra"
   ],
   "gold": 2,
   "improvement": "Mine",
   "uniques": [
    "Generated with weight [15] <in [Tundra] Regions>",
    "Generated with weight [5] <in [Jungle] Regions>",
    "Generated with weight [5] <in [Forest] Regions>",
    "Generated with weight [10] <in [Desert] Regions>",
    "Generated with weight [30] <in [Hill] Regions>",
    "Generated with weight [20] <in [Grassland] Regions>",
    "Generated with weight [20] <in [Hybrid] Regions>",
    "Generated near City States with weight [10]",
    "Doesn't generate naturally <in [{Grassland} {Fresh Water}] tiles>",
    "Doesn't generate naturally <in [Jungle] tiles> <in tiles without [Hill]>",
    "Doesn't generate naturally <in [Forest] tiles> <in tiles without [Hill]> <in tiles without [Tundra]>"
   ],
   "ru": "Медь"
  },
  "Crab": {
   "name": "Crab",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Coast"
   ],
   "food": 1,
   "gold": 1,
   "improvement": "Fishing Boats",
   "uniques": [
    "Generated with weight [30] <in [Tundra] Regions>",
    "Generated with weight [5] <in [Jungle] Regions>",
    "Generated with weight [10] <in [Forest] Regions>",
    "Generated with weight [10] <in [Hill] Regions>",
    "Generated with weight [5] <in [Plains] Regions>",
    "Generated with weight [20] <in [Grassland] Regions>",
    "Generated with weight [20] <in [Hybrid] Regions>",
    "Generated near City States with weight [15]"
   ],
   "ru": "Крабы"
  },
  "Salt": {
   "name": "Salt",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Desert",
    "Tundra",
    "Plains",
    "Forest"
   ],
   "gold": 1,
   "food": 1,
   "improvement": "Mine",
   "improvementStats": {
    "food": 1
   },
   "uniques": [
    "Generated with weight [15] <in [Tundra] Regions>",
    "Generated with weight [5] <in [Forest] Regions>",
    "Generated with weight [15] <in [Desert] Regions>",
    "Generated with weight [10] <in [Hill] Regions>",
    "Generated with weight [25] <in [Plains] Regions>",
    "Generated with weight [15] <in [Hybrid] Regions>",
    "Generated near City States with weight [10]",
    "Doesn't generate naturally <in [{Forest} {Hill}] tiles>"
   ],
   "ru": "Соль"
  },
  "Truffles": {
   "name": "Truffles",
   "resourceType": "Luxury",
   "terrainsCanBeFoundOn": [
    "Forest",
    "Marsh",
    "Jungle"
   ],
   "gold": 2,
   "improvement": "Camp",
   "improvementStats": {
    "gold": 1
   },
   "uniques": [
    "Generated with weight [5] <in [Jungle] Regions>",
    "Generated with weight [30] <in [Forest] Regions>",
    "Generated with weight [5] <in [Plains] Regions>",
    "Generated with weight [5] <in [Grassland] Regions>",
    "Generated with weight [10] <in [Hybrid] Regions>",
    "Generated near City States with weight [15]",
    "Doesn't generate naturally <in [{Forest} {Hill}] tiles>",
    "Doesn't generate naturally <in [{Tundra} {Forest}] tiles>"
   ],
   "ru": "Трюфели"
  }
 },
 "promotions": {
  "Heal Instantly": {
   "name": "Heal Instantly",
   "uniques": [
    "[This Unit] heals [50] HP",
    "Doing so will consume this opportunity to choose a Promotion"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Scout",
    "Siege",
    "Archery",
    "Ranged Gunpowder",
    "Armored",
    "Melee Water",
    "Ranged Water",
    "Submarine"
   ],
   "row": 0,
   "column": 0,
   "ru": "Немедленное исцеление",
   "notes": [
    "Этот юнит вылечивает 50 ОЗ",
    "Забирает возможность выбрать повышение"
   ]
  },
  "Accuracy I": {
   "name": "Accuracy I",
   "uniques": [
    "[+15]% Strength <when fighting in [Open terrain] tiles> <when attacking>",
    "[-90]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Siege",
    "Archery",
    "Ranged Gunpowder"
   ],
   "column": 1,
   "row": 1,
   "ru": "Точность I",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Открытая местность · когда атакует"
   ]
  },
  "Accuracy II": {
   "name": "Accuracy II",
   "prerequisites": [
    "Accuracy I"
   ],
   "uniques": [
    "[+15]% Strength <when fighting in [Open terrain] tiles> <when attacking>"
   ],
   "unitTypes": [
    "Siege",
    "Archery",
    "Ranged Gunpowder"
   ],
   "column": 1,
   "row": 2,
   "ru": "Точность II",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Открытая местность · когда атакует"
   ]
  },
  "Accuracy III": {
   "name": "Accuracy III",
   "prerequisites": [
    "Accuracy II"
   ],
   "uniques": [
    "[+15]% Strength <when fighting in [Open terrain] tiles> <when attacking>"
   ],
   "unitTypes": [
    "Siege",
    "Archery",
    "Ranged Gunpowder"
   ],
   "column": 1,
   "row": 3,
   "ru": "Точность III",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Открытая местность · когда атакует"
   ]
  },
  "Barrage I": {
   "name": "Barrage I",
   "uniques": [
    "[+15]% Strength <when fighting in [Rough terrain] tiles> <when attacking>",
    "[-90]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Siege",
    "Archery",
    "Ranged Gunpowder"
   ],
   "column": 2,
   "row": 1,
   "ru": "Заградительный огонь I",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Пересечённая местность · когда атакует"
   ]
  },
  "Barrage II": {
   "name": "Barrage II",
   "prerequisites": [
    "Barrage I"
   ],
   "uniques": [
    "[+15]% Strength <when fighting in [Rough terrain] tiles> <when attacking>"
   ],
   "unitTypes": [
    "Siege",
    "Archery",
    "Ranged Gunpowder"
   ],
   "column": 2,
   "row": 2,
   "ru": "Заградительный огонь II",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Пересечённая местность · когда атакует"
   ]
  },
  "Barrage III": {
   "name": "Barrage III",
   "prerequisites": [
    "Barrage II"
   ],
   "uniques": [
    "[+15]% Strength <when fighting in [Rough terrain] tiles> <when attacking>"
   ],
   "unitTypes": [
    "Siege",
    "Archery",
    "Ranged Gunpowder"
   ],
   "column": 2,
   "row": 3,
   "ru": "Заградительный огонь III",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Пересечённая местность · когда атакует"
   ]
  },
  "Volley": {
   "name": "Volley",
   "prerequisites": [
    "Accuracy I",
    "Barrage I"
   ],
   "uniques": [
    "[+50]% Strength <vs cities>"
   ],
   "unitTypes": [
    "Siege"
   ],
   "column": 3,
   "row": 1,
   "ru": "Залп",
   "notes": [
    "+50% к боевой мощи · против городов"
   ]
  },
  "Extended Range": {
   "name": "Extended Range",
   "prerequisites": [
    "Accuracy III",
    "Barrage III",
    "Targeting II",
    "Bombardment II",
    "Wolfpack II"
   ],
   "uniques": [
    "[+1] Range"
   ],
   "unitTypes": [
    "Archery",
    "Ranged Gunpowder",
    "Siege",
    "Ranged Water",
    "Submarine"
   ],
   "column": 3,
   "row": 3,
   "ru": "Увеличенная дальность атаки",
   "notes": [
    "+1 дальности"
   ]
  },
  "Indirect Fire": {
   "name": "Indirect Fire",
   "prerequisites": [
    "Accuracy III",
    "Barrage III",
    "Bombardment II",
    "Targeting II"
   ],
   "uniques": [
    "Ranged attacks may be performed over obstacles"
   ],
   "unitTypes": [
    "Archery",
    "Ranged Gunpowder",
    "Siege",
    "Ranged Water"
   ],
   "column": 3,
   "row": 4,
   "ru": "Непрямой огонь",
   "notes": [
    "Дальнобойные атаки могут выполняться над препятствиями"
   ]
  },
  "Shock I": {
   "name": "Shock I",
   "uniques": [
    "[+15]% Strength <when fighting in [Open terrain] tiles>",
    "[-90]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Armored"
   ],
   "column": 4,
   "row": 1,
   "ru": "Натиск I",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Открытая местность"
   ]
  },
  "Shock II": {
   "name": "Shock II",
   "prerequisites": [
    "Shock I"
   ],
   "uniques": [
    "[+15]% Strength <when fighting in [Open terrain] tiles>"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Armored"
   ],
   "column": 4,
   "row": 2,
   "ru": "Натиск II",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Открытая местность"
   ]
  },
  "Shock III": {
   "name": "Shock III",
   "prerequisites": [
    "Shock II"
   ],
   "uniques": [
    "[+15]% Strength <when fighting in [Open terrain] tiles>"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Armored"
   ],
   "column": 4,
   "row": 3,
   "ru": "Натиск III",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Открытая местность"
   ]
  },
  "Drill I": {
   "name": "Drill I",
   "uniques": [
    "[+15]% Strength <when fighting in [Rough terrain] tiles>",
    "[-90]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Armored"
   ],
   "column": 5,
   "row": 1,
   "ru": "Муштра I",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Пересечённая местность"
   ]
  },
  "Drill II": {
   "name": "Drill II",
   "prerequisites": [
    "Drill I"
   ],
   "uniques": [
    "[+15]% Strength <when fighting in [Rough terrain] tiles>"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Armored"
   ],
   "column": 5,
   "row": 2,
   "ru": "Муштра II",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Пересечённая местность"
   ]
  },
  "Drill III": {
   "name": "Drill III",
   "prerequisites": [
    "Drill II"
   ],
   "uniques": [
    "[+15]% Strength <when fighting in [Rough terrain] tiles>"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Armored"
   ],
   "column": 5,
   "row": 3,
   "ru": "Муштра III",
   "notes": [
    "+15% к боевой мощи · когда сражается на клетках Пересечённая местность"
   ]
  },
  "Charge": {
   "name": "Charge",
   "prerequisites": [
    "Shock II",
    "Drill II"
   ],
   "uniques": [
    "[+33]% Strength <vs [Wounded] units>",
    "[+200]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Mounted",
    "Armored"
   ],
   "column": 6,
   "row": 2,
   "ru": "Мощная атака",
   "notes": [
    "+33% к боевой мощи · против юнитов: Раненые"
   ]
  },
  "Besiege": {
   "name": "Besiege",
   "prerequisites": [
    "Shock II",
    "Drill II"
   ],
   "uniques": [
    "[+50]% Strength <vs cities>"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder"
   ],
   "column": 6,
   "row": 3,
   "ru": "Осада",
   "notes": [
    "+50% к боевой мощи · против городов"
   ]
  },
  "Formation I": {
   "name": "Formation I",
   "prerequisites": [
    "Shock II",
    "Drill II"
   ],
   "uniques": [
    "[+33]% Strength <vs [Mounted] units>",
    "[-50]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted"
   ],
   "column": 7,
   "row": 2,
   "ru": "Построение I",
   "notes": [
    "+33% к боевой мощи · против юнитов: Конница"
   ]
  },
  "Formation II": {
   "name": "Formation II",
   "prerequisites": [
    "Formation I"
   ],
   "uniques": [
    "[+33]% Strength <vs [Mounted] units>"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted"
   ],
   "column": 7,
   "row": 3,
   "ru": "Построение II",
   "notes": [
    "+33% к боевой мощи · против юнитов: Конница"
   ]
  },
  "Blitz": {
   "name": "Blitz",
   "prerequisites": [
    "Shock III",
    "Drill III"
   ],
   "uniques": [
    "[1] additional attacks per turn"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Armored"
   ],
   "column": 6,
   "row": 4,
   "ru": "Блиц-атака",
   "notes": [
    "1 дополнительных атак за ход"
   ]
  },
  "Woodsman": {
   "name": "Woodsman",
   "prerequisites": [
    "Shock III",
    "Drill III"
   ],
   "uniques": [
    "Double movement in [Forest]",
    "Double movement in [Jungle]"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder"
   ],
   "column": 6,
   "row": 5,
   "ru": "Следопыт",
   "notes": [
    "Двукратная скорость перемещения через Лес",
    "Двукратная скорость перемещения через Джунгли"
   ]
  },
  "Amphibious": {
   "name": "Amphibious",
   "prerequisites": [
    "Shock I",
    "Drill I"
   ],
   "uniques": [
    "Eliminates combat penalty for attacking over a river",
    "Eliminates combat penalty for attacking across a coast"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder"
   ],
   "column": 6,
   "row": 1,
   "ru": "Морской десант",
   "notes": [
    "Убирает штраф за атаку через реку",
    "Убирает штраф за атаку с суши/моря"
   ]
  },
  "Medic": {
   "name": "Medic",
   "prerequisites": [
    "Shock I",
    "Drill I",
    "Scouting II",
    "Survivalism II"
   ],
   "uniques": [
    "All adjacent units heal [+5] HP when healing",
    "[-50]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Scout"
   ],
   "column": 10,
   "row": 1,
   "ru": "Медик",
   "notes": [
    "Все соседние юниты восстанавливают +5 ОЗ при лечении"
   ]
  },
  "Medic II": {
   "name": "Medic II",
   "prerequisites": [
    "Medic"
   ],
   "uniques": [
    "[+5] HP when healing <in [Foreign Land] tiles>",
    "All adjacent units heal [+5] HP when healing"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Scout"
   ],
   "column": 10,
   "row": 2,
   "ru": "Медик II",
   "notes": [
    "+5 ОЗ, когда лечится · на клетках Чужая территория",
    "Все соседние юниты восстанавливают +5 ОЗ при лечении"
   ]
  },
  "Scouting I": {
   "name": "Scouting I",
   "uniques": [
    "[+1] Sight"
   ],
   "unitTypes": [
    "Scout"
   ],
   "column": 8,
   "row": 1,
   "ru": "Разведка I",
   "notes": [
    "+1 к радиусу обзора"
   ]
  },
  "Scouting II": {
   "name": "Scouting II",
   "prerequisites": [
    "Scouting I"
   ],
   "uniques": [
    "[+1] Sight"
   ],
   "unitTypes": [
    "Scout"
   ],
   "column": 8,
   "row": 2,
   "ru": "Разведка II",
   "notes": [
    "+1 к радиусу обзора"
   ]
  },
  "Scouting III": {
   "name": "Scouting III",
   "prerequisites": [
    "Scouting II"
   ],
   "uniques": [
    "[+1] Movement"
   ],
   "unitTypes": [
    "Scout"
   ],
   "column": 8,
   "row": 3,
   "ru": "Разведка III",
   "notes": [
    "+1 к передвижению"
   ]
  },
  "Survivalism I": {
   "name": "Survivalism I",
   "uniques": [
    "[+5] HP when healing <in [Foreign Land] tiles>",
    "[+25]% Strength <when defending>"
   ],
   "unitTypes": [
    "Scout"
   ],
   "column": 9,
   "row": 1,
   "ru": "Выживание I",
   "notes": [
    "+5 ОЗ, когда лечится · на клетках Чужая территория",
    "+25% к боевой мощи · когда защищается"
   ]
  },
  "Survivalism II": {
   "name": "Survivalism II",
   "prerequisites": [
    "Survivalism I"
   ],
   "uniques": [
    "[+5] HP when healing <in [Foreign Land] tiles>",
    "[+25]% Strength <when defending>"
   ],
   "unitTypes": [
    "Scout"
   ],
   "column": 9,
   "row": 2,
   "ru": "Выживание II",
   "notes": [
    "+5 ОЗ, когда лечится · на клетках Чужая территория",
    "+25% к боевой мощи · когда защищается"
   ]
  },
  "Survivalism III": {
   "name": "Survivalism III",
   "prerequisites": [
    "Survivalism II"
   ],
   "uniques": [
    "Unit will heal every turn, even if it performs an action",
    "Withdraws before melee combat <with [75]% chance>"
   ],
   "unitTypes": [
    "Scout"
   ],
   "column": 9,
   "row": 3,
   "ru": "Выживание III",
   "notes": [
    "Юнит излечивается на каждом ходу, даже при выполнении действия",
    "Отступает перед ближним боем · с 75% шансом"
   ]
  },
  "Boarding Party I": {
   "name": "Boarding Party I",
   "uniques": [
    "[+15]% Strength <vs [Water] units>"
   ],
   "unitTypes": [
    "Melee Water"
   ],
   "column": 11,
   "row": 1,
   "ru": "Абордажная команда I",
   "notes": [
    "+15% к боевой мощи · против юнитов: Морские"
   ]
  },
  "Boarding Party II": {
   "name": "Boarding Party II",
   "prerequisites": [
    "Boarding Party I"
   ],
   "uniques": [
    "[+15]% Strength <vs [Water] units>"
   ],
   "unitTypes": [
    "Melee Water"
   ],
   "column": 11,
   "row": 2,
   "ru": "Абордажная команда II",
   "notes": [
    "+15% к боевой мощи · против юнитов: Морские"
   ]
  },
  "Boarding Party III": {
   "name": "Boarding Party III",
   "prerequisites": [
    "Boarding Party II"
   ],
   "uniques": [
    "[+15]% Strength <vs [Water] units>"
   ],
   "unitTypes": [
    "Melee Water"
   ],
   "column": 11,
   "row": 3,
   "ru": "Абордажная команда III",
   "notes": [
    "+15% к боевой мощи · против юнитов: Морские"
   ]
  },
  "Coastal Raider I": {
   "name": "Coastal Raider I",
   "uniques": [
    "[+20]% Strength <vs cities>",
    "Earn [33]% of the damage done to [City] units as [Gold]"
   ],
   "unitTypes": [
    "Melee Water"
   ],
   "column": 12,
   "row": 1,
   "ru": "Грабитель побережий I",
   "notes": [
    "+20% к боевой мощи · против городов",
    "Получает 33% от урона, нанесенному юнитам: Город в виде Золото"
   ]
  },
  "Coastal Raider II": {
   "name": "Coastal Raider II",
   "prerequisites": [
    "Coastal Raider I"
   ],
   "uniques": [
    "[+20]% Strength <vs cities>",
    "Earn [33]% of the damage done to [City] units as [Gold]"
   ],
   "unitTypes": [
    "Melee Water"
   ],
   "column": 12,
   "row": 2,
   "ru": "Грабитель побережий II",
   "notes": [
    "+20% к боевой мощи · против городов",
    "Получает 33% от урона, нанесенному юнитам: Город в виде Золото"
   ]
  },
  "Coastal Raider III": {
   "name": "Coastal Raider III",
   "prerequisites": [
    "Coastal Raider II"
   ],
   "uniques": [
    "[+20]% Strength <vs cities>",
    "Earn [33]% of the damage done to [City] units as [Gold]"
   ],
   "unitTypes": [
    "Melee Water"
   ],
   "column": 12,
   "row": 3,
   "ru": "Грабитель побережий III",
   "notes": [
    "+20% к боевой мощи · против городов",
    "Получает 33% от урона, нанесенному юнитам: Город в виде Золото"
   ]
  },
  "Landing Party": {
   "name": "Landing Party",
   "uniques": [
    "Eliminates combat penalty for attacking across a coast"
   ],
   "unitTypes": [
    "Melee Water"
   ],
   "column": 12,
   "row": 5,
   "ru": "Морской десант",
   "notes": [
    "Убирает штраф за атаку с суши/моря"
   ]
  },
  "Targeting I": {
   "name": "Targeting I",
   "uniques": [
    "[+15]% Strength <vs [Water] units>"
   ],
   "unitTypes": [
    "Ranged Water"
   ],
   "column": 13,
   "row": 1,
   "ru": "Наведение I",
   "notes": [
    "+15% к боевой мощи · против юнитов: Морские"
   ]
  },
  "Targeting II": {
   "name": "Targeting II",
   "prerequisites": [
    "Targeting I"
   ],
   "uniques": [
    "[+15]% Strength <vs [Water] units>"
   ],
   "unitTypes": [
    "Ranged Water"
   ],
   "column": 13,
   "row": 2,
   "ru": "Наведение II",
   "notes": [
    "+15% к боевой мощи · против юнитов: Морские"
   ]
  },
  "Targeting III": {
   "name": "Targeting III",
   "prerequisites": [
    "Targeting II"
   ],
   "uniques": [
    "[+15]% Strength <vs [Water] units>"
   ],
   "unitTypes": [
    "Ranged Water"
   ],
   "column": 13,
   "row": 3,
   "ru": "Наведение III",
   "notes": [
    "+15% к боевой мощи · против юнитов: Морские"
   ]
  },
  "Wolfpack I": {
   "name": "Wolfpack I",
   "uniques": [
    "[+25]% Strength <when attacking>"
   ],
   "unitTypes": [
    "Submarine"
   ],
   "column": 14,
   "row": 1,
   "ru": "Волчья стая I",
   "notes": [
    "+25% к боевой мощи · когда атакует"
   ]
  },
  "Wolfpack II": {
   "name": "Wolfpack II",
   "prerequisites": [
    "Wolfpack I"
   ],
   "uniques": [
    "[+25]% Strength <when attacking>"
   ],
   "unitTypes": [
    "Submarine"
   ],
   "column": 14,
   "row": 2,
   "ru": "Волчья стая II",
   "notes": [
    "+25% к боевой мощи · когда атакует"
   ]
  },
  "Wolfpack III": {
   "name": "Wolfpack III",
   "prerequisites": [
    "Wolfpack II"
   ],
   "uniques": [
    "[+25]% Strength <when attacking>"
   ],
   "unitTypes": [
    "Submarine"
   ],
   "column": 14,
   "row": 3,
   "ru": "Волчья стая III",
   "notes": [
    "+25% к боевой мощи · когда атакует"
   ]
  },
  "Armor Plating I": {
   "name": "Armor Plating I",
   "uniques": [
    "[+25]% Strength <when defending>"
   ],
   "unitTypes": [
    "Aircraft Carrier"
   ],
   "column": 15,
   "row": 1,
   "ru": "Бронирование I",
   "notes": [
    "+25% к боевой мощи · когда защищается"
   ]
  },
  "Armor Plating II": {
   "name": "Armor Plating II",
   "prerequisites": [
    "Armor Plating I"
   ],
   "uniques": [
    "[+25]% Strength <when defending>"
   ],
   "unitTypes": [
    "Aircraft Carrier"
   ],
   "column": 15,
   "row": 2,
   "ru": "Бронирование II",
   "notes": [
    "+25% к боевой мощи · когда защищается"
   ]
  },
  "Armor Plating III": {
   "name": "Armor Plating III",
   "prerequisites": [
    "Armor Plating II"
   ],
   "uniques": [
    "[+25]% Strength <when defending>"
   ],
   "unitTypes": [
    "Aircraft Carrier"
   ],
   "column": 15,
   "row": 3,
   "ru": "Бронирование III",
   "notes": [
    "+25% к боевой мощи · когда защищается"
   ]
  },
  "Flight Deck I": {
   "name": "Flight Deck I",
   "uniques": [
    "Can carry [1] extra [Aircraft] units"
   ],
   "unitTypes": [
    "Aircraft Carrier"
   ],
   "column": 16,
   "row": 1,
   "ru": "Лётная палуба I",
   "notes": [
    "Может переносить на 1 больше юнитов: Самолёт"
   ]
  },
  "Flight Deck II": {
   "name": "Flight Deck II",
   "prerequisites": [
    "Flight Deck I"
   ],
   "uniques": [
    "Can carry [1] extra [Aircraft] units"
   ],
   "unitTypes": [
    "Aircraft Carrier"
   ],
   "column": 16,
   "row": 2,
   "ru": "Лётная палуба II",
   "notes": [
    "Может переносить на 1 больше юнитов: Самолёт"
   ]
  },
  "Flight Deck III": {
   "name": "Flight Deck III",
   "prerequisites": [
    "Flight Deck II"
   ],
   "uniques": [
    "Can carry [1] extra [Aircraft] units"
   ],
   "unitTypes": [
    "Aircraft Carrier"
   ],
   "column": 16,
   "row": 3,
   "ru": "Лётная палуба III",
   "notes": [
    "Может переносить на 1 больше юнитов: Самолёт"
   ]
  },
  "Supply": {
   "name": "Supply",
   "prerequisites": [
    "Bombardment III",
    "Targeting III",
    "Boarding Party III",
    "Coastal Raider III"
   ],
   "uniques": [
    "May heal outside of friendly territory",
    "[+15] HP when healing <in [Foreign Land] tiles>"
   ],
   "unitTypes": [
    "Melee Water",
    "Ranged Water"
   ],
   "column": 16,
   "row": 4,
   "ru": "Снабжение",
   "notes": [
    "Может лечится вне дружественной территории",
    "+15 ОЗ, когда лечится · на клетках Чужая территория"
   ]
  },
  "Siege I": {
   "name": "Siege I",
   "uniques": [
    "[+33]% Strength <vs cities>",
    "[-100]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Bomber"
   ],
   "column": 17,
   "row": 1,
   "ru": "Осада I",
   "notes": [
    "+33% к боевой мощи · против городов"
   ]
  },
  "Siege II": {
   "name": "Siege II",
   "prerequisites": [
    "Siege I"
   ],
   "uniques": [
    "[+33]% Strength <vs cities>"
   ],
   "unitTypes": [
    "Bomber"
   ],
   "column": 17,
   "row": 2,
   "ru": "Осада II",
   "notes": [
    "+33% к боевой мощи · против городов"
   ]
  },
  "Siege III": {
   "name": "Siege III",
   "prerequisites": [
    "Siege II"
   ],
   "uniques": [
    "[+34]% Strength <vs cities>"
   ],
   "unitTypes": [
    "Bomber"
   ],
   "column": 17,
   "row": 3,
   "ru": "Осада III",
   "notes": [
    "+34% к боевой мощи · против городов"
   ]
  },
  "Evasion": {
   "name": "Evasion",
   "prerequisites": [
    "Siege II",
    "Bombardment II"
   ],
   "uniques": [
    "Damage taken from interception reduced by [50]%",
    "[+200]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Bomber"
   ],
   "column": 17,
   "row": 4,
   "ru": "Уклонение",
   "notes": [
    "Урон от перехвата уменьшен на 50%"
   ]
  },
  "Interception I": {
   "name": "Interception I",
   "uniques": [
    "[+33]% Damage when intercepting"
   ],
   "unitTypes": [
    "Fighter"
   ],
   "column": 18,
   "row": 1,
   "ru": "Перехват I",
   "notes": [
    "+33% к урону при перехвате"
   ]
  },
  "Interception II": {
   "name": "Interception II",
   "prerequisites": [
    "Interception I"
   ],
   "uniques": [
    "[+33]% Damage when intercepting"
   ],
   "unitTypes": [
    "Fighter"
   ],
   "column": 18,
   "row": 2,
   "ru": "Перехват II",
   "notes": [
    "+33% к урону при перехвате"
   ]
  },
  "Interception III": {
   "name": "Interception III",
   "prerequisites": [
    "Interception II"
   ],
   "uniques": [
    "[+34]% Damage when intercepting"
   ],
   "unitTypes": [
    "Fighter"
   ],
   "column": 18,
   "row": 3,
   "ru": "Перехват III",
   "notes": [
    "+34% к урону при перехвате"
   ]
  },
  "Dogfighting I": {
   "name": "Dogfighting I",
   "uniques": [
    "[+33]% Strength when performing Air Sweep"
   ],
   "unitTypes": [
    "Fighter"
   ],
   "column": 19,
   "row": 1,
   "ru": "Воздушный бой I",
   "notes": [
    "+33% к боевой мощи во время проведения воздушной зачистки"
   ]
  },
  "Dogfighting II": {
   "name": "Dogfighting II",
   "prerequisites": [
    "Dogfighting I"
   ],
   "uniques": [
    "[+33]% Strength when performing Air Sweep"
   ],
   "unitTypes": [
    "Fighter"
   ],
   "column": 19,
   "row": 2,
   "ru": "Воздушный бой II",
   "notes": [
    "+33% к боевой мощи во время проведения воздушной зачистки"
   ]
  },
  "Dogfighting III": {
   "name": "Dogfighting III",
   "prerequisites": [
    "Dogfighting II"
   ],
   "uniques": [
    "[+34]% Strength when performing Air Sweep"
   ],
   "unitTypes": [
    "Fighter"
   ],
   "column": 19,
   "row": 3,
   "ru": "Воздушный бой III",
   "notes": [
    "+34% к боевой мощи во время проведения воздушной зачистки"
   ]
  },
  "Air Targeting I": {
   "name": "Air Targeting I",
   "prerequisites": [
    "Interception I",
    "Siege I",
    "Bombardment I",
    "Dogfighting I"
   ],
   "uniques": [
    "[+33]% Strength <vs [Water] units>",
    "[-100]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Fighter",
    "Bomber"
   ],
   "column": 20,
   "row": 1,
   "ru": "Воздушное прицеливание I",
   "notes": [
    "+33% к боевой мощи · против юнитов: Морские"
   ]
  },
  "Air Targeting II": {
   "name": "Air Targeting II",
   "prerequisites": [
    "Air Targeting I"
   ],
   "uniques": [
    "[+33]% Strength <vs [Water] units>"
   ],
   "unitTypes": [
    "Fighter",
    "Bomber"
   ],
   "column": 20,
   "row": 2,
   "ru": "Воздушное прицеливание II",
   "notes": [
    "+33% к боевой мощи · против юнитов: Морские"
   ]
  },
  "Sortie": {
   "name": "Sortie",
   "prerequisites": [
    "Interception II",
    "Dogfighting II"
   ],
   "uniques": [
    "[1] extra interceptions may be made per turn",
    "[-100]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Fighter"
   ],
   "column": 21,
   "row": 2,
   "ru": "Вылазка",
   "notes": [
    "Может сделать на 1 больше перехватов за ход"
   ]
  },
  "Operational Range": {
   "name": "Operational Range",
   "prerequisites": [
    "Interception I",
    "Dogfighting I",
    "Siege I",
    "Bombardment I"
   ],
   "uniques": [
    "[+2] Range",
    "[-90]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Fighter",
    "Bomber"
   ],
   "column": 21,
   "row": 1,
   "ru": "Дальность",
   "notes": [
    "+2 дальности"
   ]
  },
  "Air Repair": {
   "name": "Air Repair",
   "prerequisites": [
    "Interception II",
    "Dogfighting II",
    "Siege II",
    "Bombardment II",
    "Mobility II",
    "Anti-Armor II"
   ],
   "uniques": [
    "Unit will heal every turn, even if it performs an action"
   ],
   "unitTypes": [
    "Fighter",
    "Bomber",
    "Helicopter"
   ],
   "column": 21,
   "row": 3,
   "ru": "Починка авиации",
   "notes": [
    "Юнит излечивается на каждом ходу, даже при выполнении действия"
   ]
  },
  "Mobility I": {
   "name": "Mobility I",
   "uniques": [
    "[+1] Movement"
   ],
   "unitTypes": [
    "Helicopter"
   ],
   "column": 22,
   "row": 1,
   "ru": "Маневренность I",
   "notes": [
    "+1 к передвижению"
   ]
  },
  "Mobility II": {
   "name": "Mobility II",
   "prerequisites": [
    "Mobility I"
   ],
   "uniques": [
    "[+1] Movement"
   ],
   "unitTypes": [
    "Helicopter"
   ],
   "column": 22,
   "row": 2,
   "ru": "Маневренность II",
   "notes": [
    "+1 к передвижению"
   ]
  },
  "Anti-Armor I": {
   "name": "Anti-Armor I",
   "uniques": [
    "[+25]% Strength <vs [Armored] units>"
   ],
   "unitTypes": [
    "Helicopter"
   ],
   "column": 23,
   "row": 1,
   "ru": "Бронепробитие I",
   "notes": [
    "+25% к боевой мощи · против юнитов: Бронированный"
   ]
  },
  "Anti-Armor II": {
   "name": "Anti-Armor II",
   "prerequisites": [
    "Anti-Armor I"
   ],
   "uniques": [
    "[+25]% Strength <vs [Armored] units>"
   ],
   "unitTypes": [
    "Helicopter"
   ],
   "column": 23,
   "row": 2,
   "ru": "Бронепробитие II",
   "notes": [
    "+25% к боевой мощи · против юнитов: Бронированный"
   ]
  },
  "Cover I": {
   "name": "Cover I",
   "uniques": [
    "[+33]% Strength <vs [Ranged] units> <when defending>",
    "[-100]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Archery",
    "Ranged Gunpowder",
    "Siege"
   ],
   "column": 24,
   "row": 1,
   "ru": "Прикрытие I",
   "notes": [
    "+33% к боевой мощи · против юнитов: Дальнобойный · когда защищается"
   ]
  },
  "Cover II": {
   "name": "Cover II",
   "prerequisites": [
    "Cover I"
   ],
   "uniques": [
    "[+33]% Strength <vs [Ranged] units> <when defending>"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Archery",
    "Ranged Gunpowder",
    "Siege"
   ],
   "column": 24,
   "row": 2,
   "ru": "Прикрытие II",
   "notes": [
    "+33% к боевой мощи · против юнитов: Дальнобойный · когда защищается"
   ]
  },
  "March": {
   "name": "March",
   "prerequisites": [
    "Accuracy II",
    "Barrage II",
    "Shock III",
    "Drill III"
   ],
   "uniques": [
    "Unit will heal every turn, even if it performs an action"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Archery",
    "Ranged Gunpowder",
    "Siege",
    "Mounted"
   ],
   "column": 10,
   "row": 3,
   "ru": "Марш",
   "notes": [
    "Юнит излечивается на каждом ходу, даже при выполнении действия"
   ]
  },
  "Mobility": {
   "name": "Mobility",
   "prerequisites": [
    "Shock II",
    "Drill II",
    "Targeting I",
    "Bombardment I",
    "Boarding Party I",
    "Coastal Raider I",
    "Wolfpack I"
   ],
   "uniques": [
    "[+1] Movement"
   ],
   "unitTypes": [
    "Mounted",
    "Melee Water",
    "Ranged Water",
    "Armored",
    "Submarine"
   ],
   "column": 24,
   "row": 3,
   "ru": "Маневренность",
   "notes": [
    "+1 к передвижению"
   ]
  },
  "Sentry": {
   "name": "Sentry",
   "prerequisites": [
    "Accuracy I",
    "Barrage I",
    "Shock II",
    "Drill II",
    "Bombardment I",
    "Targeting I",
    "Boarding Party I",
    "Coastal Raider I"
   ],
   "uniques": [
    "[+1] Sight"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Mounted",
    "Ranged Water",
    "Armored",
    "Melee Water"
   ],
   "column": 24,
   "row": 4,
   "ru": "Часовой",
   "notes": [
    "+1 к радиусу обзора"
   ]
  },
  "Logistics": {
   "name": "Logistics",
   "prerequisites": [
    "Accuracy III",
    "Barrage III",
    "Targeting III",
    "Wolfpack III",
    "Bombardment III",
    "Coastal Raider III",
    "Boarding Party III",
    "Siege III",
    "Mobility II",
    "Anti-Armor II"
   ],
   "uniques": [
    "[1] additional attacks per turn",
    "Can move after attacking"
   ],
   "unitTypes": [
    "Archery",
    "Ranged Gunpowder",
    "Siege",
    "Melee Water",
    "Ranged Water",
    "Submarine",
    "Fighter",
    "Bomber",
    "Helicopter"
   ],
   "column": 24,
   "row": 5,
   "ru": "Логистика",
   "notes": [
    "1 дополнительных атак за ход",
    "Может двигаться после атаки"
   ]
  },
  "Ambush I": {
   "name": "Ambush I",
   "uniques": [
    "[+33]% Strength <vs [Armored] units>",
    "[-100]% weight to this choice for AI decisions"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Fighter",
    "Bomber"
   ],
   "column": 25,
   "row": 1,
   "ru": "Засада I",
   "notes": [
    "+33% к боевой мощи · против юнитов: Бронированный"
   ]
  },
  "Ambush II": {
   "name": "Ambush II",
   "prerequisites": [
    "Ambush I"
   ],
   "uniques": [
    "[+33]% Strength <vs [Armored] units>"
   ],
   "unitTypes": [
    "Sword",
    "Gunpowder",
    "Fighter",
    "Bomber"
   ],
   "column": 25,
   "row": 2,
   "ru": "Засада II",
   "notes": [
    "+33% к боевой мощи · против юнитов: Бронированный"
   ]
  },
  "Bombardment I": {
   "name": "Bombardment I",
   "uniques": [
    "[+33]% Strength <vs [Land] units>"
   ],
   "unitTypes": [
    "Ranged Water",
    "Fighter",
    "Bomber"
   ],
   "column": 26,
   "row": 1,
   "ru": "Бомбардировка I",
   "notes": [
    "+33% к боевой мощи · против юнитов: Наземные"
   ]
  },
  "Bombardment II": {
   "name": "Bombardment II",
   "prerequisites": [
    "Bombardment I"
   ],
   "uniques": [
    "[+33]% Strength <vs [Land] units>"
   ],
   "unitTypes": [
    "Ranged Water",
    "Fighter",
    "Bomber"
   ],
   "column": 26,
   "row": 2,
   "ru": "Бомбардировка II",
   "notes": [
    "+33% к боевой мощи · против юнитов: Наземные"
   ]
  },
  "Bombardment III": {
   "name": "Bombardment III",
   "prerequisites": [
    "Bombardment II"
   ],
   "uniques": [
    "[+34]% Strength <vs [Land] units>"
   ],
   "unitTypes": [
    "Ranged Water",
    "Fighter",
    "Bomber"
   ],
   "column": 26,
   "row": 3,
   "ru": "Бомбардировка III",
   "notes": [
    "+34% к боевой мощи · против юнитов: Наземные"
   ]
  },
  "Morale": {
   "name": "Morale",
   "uniques": [
    "[+15]% Strength"
   ],
   "ru": "Мораль",
   "notes": [
    "+15% к боевой мощи"
   ]
  },
  "Great Generals I": {
   "name": "Great Generals I",
   "uniques": [
    "[Great General] is earned [50]% faster"
   ],
   "ru": "Великие полководцы I",
   "notes": [
    "Великий полководец появляется на 50% быстрее"
   ]
  },
  "Great Generals II": {
   "name": "Great Generals II",
   "uniques": [
    "[Great General] is earned [100]% faster"
   ],
   "ru": "Великие полководцы II",
   "notes": [
    "Великий полководец появляется на 100% быстрее"
   ]
  },
  "Quick Study": {
   "name": "Quick Study",
   "uniques": [
    "[+50]% XP gained from combat"
   ],
   "ru": "Быстрое обучение",
   "notes": [
    "Бой приносит +50% опыта"
   ]
  },
  "Haka War Dance": {
   "name": "Haka War Dance",
   "uniques": [
    "[-10]% Strength for enemy [Military] units in adjacent [All] tiles"
   ],
   "ru": "Военный танец хака",
   "notes": [
    "-10% к боевой мощи вражеских юнитов: Военный на соседних клетках Все"
   ]
  },
  "Rejuvenation": {
   "name": "Rejuvenation",
   "uniques": [
    "All healing effects doubled"
   ],
   "ru": "Восстановление",
   "notes": [
    "Все эффекты лечения удвоены"
   ]
  },
  "Slinger Withdraw": {
   "name": "Slinger Withdraw",
   "uniques": [
    "Withdraws before melee combat <with [80]% chance>"
   ],
   "ru": "Отступление перед атакой",
   "notes": [
    "Отступает перед ближним боем · с 80% шансом"
   ]
  },
  "Ignore terrain cost": {
   "name": "Ignore terrain cost",
   "uniques": [
    "Ignores terrain cost"
   ],
   "ru": "Без штрафов местности",
   "notes": [
    "Игнорирует штрафы ОП за местность"
   ]
  },
  "Pictish Courage": {
   "name": "Pictish Courage",
   "uniques": [
    "No movement cost to pillage",
    "[+20]% Strength <when fighting in [Foreign Land] tiles>"
   ],
   "ru": "Мужество пиктов",
   "notes": [
    "Не тратит ОП на грабёж",
    "+20% к боевой мощи · когда сражается на клетках Чужая территория"
   ]
  },
  "Home Sweet Home": {
   "name": "Home Sweet Home",
   "uniques": [
    "[+30]% Strength decreasing with distance from the capital"
   ],
   "ru": "Дом, милый дом",
   "notes": [
    "Боевая мощь уменьшается на +30% с отдалением от столицы"
   ]
  },
  "Devout": {
   "name": "Devout",
   "uniques": [
    "Can Spread Religion <[1] additional time(s)>"
   ],
   "ru": "Набожный",
   "notes": [
    "Может распространять религию · 1 дополнительных раз(а)"
   ]
  },
  "[Mohawk Warrior] ability": {
   "name": "[Mohawk Warrior] ability",
   "uniques": [
    "[+33]% Strength <when fighting in [Forest] tiles>",
    "[+33]% Strength <when fighting in [Jungle] tiles>"
   ],
   "ru": "[Mohawk Warrior] ability",
   "notes": [
    "+33% к боевой мощи · когда сражается на клетках Лес",
    "+33% к боевой мощи · когда сражается на клетках Джунгли"
   ]
  },
  "[Jaguar] ability": {
   "name": "[Jaguar] ability",
   "uniques": [
    "[+33]% Strength <when fighting in [Forest] tiles>",
    "[+33]% Strength <when fighting in [Jungle] tiles>",
    "Heals [25] damage if it kills a unit"
   ],
   "ru": "[Jaguar] ability",
   "notes": [
    "+33% к боевой мощи · когда сражается на клетках Лес",
    "+33% к боевой мощи · когда сражается на клетках Джунгли",
    "Восстанавливает 25 здоровья, когда уничтожает юнит"
   ]
  },
  "[Persian Immortal] ability": {
   "name": "[Persian Immortal] ability",
   "uniques": [
    "[+10] HP when healing"
   ],
   "ru": "[Persian Immortal] ability",
   "notes": [
    "+10 ОЗ, когда лечится"
   ]
  },
  "[Conquistador] ability": {
   "name": "[Conquistador] ability",
   "uniques": [
    "[+100]% Strength <when defending> <when [Embarked]>"
   ],
   "ru": "[Conquistador] ability",
   "notes": [
    "+100% к боевой мощи · когда защищается · когда Погруженные"
   ]
  },
  "[Janissary] ability": {
   "name": "[Janissary] ability",
   "uniques": [
    "Heals [50] damage if it kills a unit",
    "[+25]% Strength <when attacking>"
   ],
   "ru": "[Janissary] ability",
   "notes": [
    "Восстанавливает 50 здоровья, когда уничтожает юнит",
    "+25% к боевой мощи · когда атакует"
   ]
  },
  "[Sipahi] ability": {
   "name": "[Sipahi] ability",
   "uniques": [
    "No movement cost to pillage"
   ],
   "ru": "[Sipahi] ability",
   "notes": [
    "Не тратит ОП на грабёж"
   ]
  },
  "[Cossack] ability": {
   "name": "[Cossack] ability",
   "uniques": [
    "[+50]% Strength <vs [Wounded] units>"
   ],
   "ru": "[Cossack] ability",
   "notes": [
    "+50% к боевой мощи · против юнитов: Раненые"
   ]
  },
  "[Hussar] ability": {
   "name": "[Hussar] ability",
   "uniques": [
    "[+50]% to Flank Attack bonuses"
   ],
   "ru": "[Hussar] ability",
   "notes": [
    "+50% к бонусу атаки с фланга"
   ]
  },
  "[Norwegian Ski Infantry] ability": {
   "name": "[Norwegian Ski Infantry] ability",
   "uniques": [
    "[+25]% Strength <when fighting in [Snow] tiles>",
    "[+25]% Strength <when fighting in [Tundra] tiles>",
    "[+25]% Strength <when fighting in [Hill] tiles>",
    "Double movement in [Snow]",
    "Double movement in [Tundra]",
    "Double movement in [Hill]"
   ],
   "ru": "[Norwegian Ski Infantry] ability",
   "notes": [
    "+25% к боевой мощи · когда сражается на клетках Снег",
    "+25% к боевой мощи · когда сражается на клетках Тундра",
    "+25% к боевой мощи · когда сражается на клетках Холм",
    "Двукратная скорость перемещения через Снег",
    "Двукратная скорость перемещения через Тундра",
    "Двукратная скорость перемещения через Холм"
   ]
  },
  "[Hakkapeliitta] ability": {
   "name": "[Hakkapeliitta] ability",
   "uniques": [
    "Transfer Movement to [Great General]",
    "[+15]% Strength <when stacked with a [Great General] unit>"
   ],
   "ru": "[Hakkapeliitta] ability",
   "notes": [
    "Передаёт ОП юниту Великий полководец",
    "+15% к боевой мощи · когда в сопровождении с Великий полководец юнитом"
   ]
  },
  "[Zero] ability": {
   "name": "[Zero] ability",
   "uniques": [
    "[+33]% Strength <vs [Fighter] units>"
   ],
   "ru": "[Zero] ability",
   "notes": [
    "+33% к боевой мощи · против юнитов: Истребитель"
   ]
  },
  "[Chu-Ko-Nu] ability": {
   "name": "[Chu-Ko-Nu] ability",
   "uniques": [
    "[1] additional attacks per turn",
    "Can move after attacking"
   ],
   "ru": "[Chu-Ko-Nu] ability",
   "notes": [
    "1 дополнительных атак за ход",
    "Может двигаться после атаки"
   ]
  },
  "[Privateer] ability": {
   "name": "[Privateer] ability",
   "uniques": [
    "May capture killed [Water] units"
   ],
   "ru": "[Privateer] ability",
   "notes": [
    "Может захватывать разгромленных юнитов: Морские"
   ]
  },
  "Unable to pillage tiles": {
   "name": "Unable to pillage tiles",
   "uniques": [
    "Unable to pillage tiles"
   ],
   "ru": "Не может разграблять клетки",
   "notes": [
    "Не может разграблять клетки"
   ]
  }
 },
 "beliefs": {
  "Ancestor Worship": {
   "name": "Ancestor Worship",
   "type": "Pantheon",
   "uniques": [
    "[+1 Culture] from every [Shrine]"
   ],
   "ru": "Культ предков",
   "notes": [
    "+1 культуры от каждого: Святилище"
   ]
  },
  "Dance of the Aurora": {
   "name": "Dance of the Aurora",
   "type": "Pantheon",
   "uniques": [
    "[+1 Faith] from [Tundra] tiles without [Forest] [in this city]"
   ],
   "ru": "Танец Авроры",
   "notes": [
    "+1 веры от клеток Тундра, не имеющих Лес в этом городе"
   ]
  },
  "Desert Folklore": {
   "name": "Desert Folklore",
   "type": "Pantheon",
   "uniques": [
    "[+1 Faith] from every [Desert]"
   ],
   "ru": "Легенда пустыни",
   "notes": [
    "+1 веры от каждого: Пустыня"
   ]
  },
  "Faith Healers": {
   "name": "Faith Healers",
   "type": "Pantheon",
   "uniques": [
    "[All] Units adjacent to this city heal [+30] HP per turn when healing"
   ],
   "ru": "Целители",
   "notes": [
    "Все юниты рядом с городом восстанавливают +30 ОЗ за ход во время лечения"
   ]
  },
  "Fertility Rites": {
   "name": "Fertility Rites",
   "type": "Pantheon",
   "uniques": [
    "[+10]% growth [in this city]"
   ],
   "ru": "Обряды плодородия",
   "notes": [
    "+10% к росту в этом городе"
   ]
  },
  "God of Craftsmen": {
   "name": "God of Craftsmen",
   "type": "Pantheon",
   "uniques": [
    "[+1 Production] [in cities following this religion] <in cities with at least [3] [Population]>"
   ],
   "ru": "Бог ремесленников",
   "notes": [
    "+1 производства в городах, следующих этой религии · в городах, имеющих как минимум 3 Население"
   ]
  },
  "God of the Open Sky": {
   "name": "God of the Open Sky",
   "type": "Pantheon",
   "uniques": [
    "[+1 Culture] from every [Pasture]"
   ],
   "ru": "Бог открытого неба",
   "notes": [
    "+1 культуры от каждого: Выгон"
   ]
  },
  "God of the Sea": {
   "name": "God of the Sea",
   "type": "Pantheon",
   "uniques": [
    "[+1 Production] from every [Fishing Boats]"
   ],
   "ru": "Бог моря",
   "notes": [
    "+1 производства от каждого: Рыбацкие лодки"
   ]
  },
  "God of War": {
   "name": "God of War",
   "type": "Pantheon",
   "uniques": [
    "Earn [50]% of [Military] unit's [Strength] as [Faith] when killed within 4 tiles of a city following this religion"
   ],
   "ru": "Бог войны",
   "notes": [
    "Получает 50% Мощь Военный юнита в виде Вера при его уничтожении в радиусе 4 клеток от города, следующего этой религии"
   ]
  },
  "Goddess of Festivals": {
   "name": "Goddess of Festivals",
   "type": "Pantheon",
   "uniques": [
    "[+1 Culture, +1 Faith] from every [Wine]",
    "[+1 Culture, +1 Faith] from every [Incense]"
   ],
   "ru": "Богиня празднеств",
   "notes": [
    "+1 культуры, +1 веры от каждого: Вино",
    "+1 культуры, +1 веры от каждого: Благовония"
   ]
  },
  "Goddess of Love": {
   "name": "Goddess of Love",
   "type": "Pantheon",
   "uniques": [
    "[+1 Happiness] [in cities following this religion] <in cities with at least [6] [Population]>"
   ],
   "ru": "Богиня любви",
   "notes": [
    "+1 счастья в городах, следующих этой религии · в городах, имеющих как минимум 6 Население"
   ]
  },
  "Goddess of Protection": {
   "name": "Goddess of Protection",
   "type": "Pantheon",
   "uniques": [
    "[+30]% Strength for cities <when attacking>"
   ],
   "ru": "Богиня защиты",
   "notes": [
    "+30% к мощи городов · когда атакует"
   ]
  },
  "Goddess of the Hunt": {
   "name": "Goddess of the Hunt",
   "type": "Pantheon",
   "uniques": [
    "[+1 Food] from every [Camp]"
   ],
   "ru": "Богиня охоты",
   "notes": [
    "+1 пищи от каждого: Лагерь"
   ]
  },
  "Messenger of the Gods": {
   "name": "Messenger of the Gods",
   "type": "Pantheon",
   "uniques": [
    "[+2 Science] from each Trade Route"
   ],
   "ru": "Посланник богов",
   "notes": [
    "+2 науки от каждого торгового маршрута"
   ]
  },
  "Monument to the Gods": {
   "name": "Monument to the Gods",
   "type": "Pantheon",
   "uniques": [
    "[+15]% Production when constructing [Ancient era] wonders [in cities following this religion]",
    "[+15]% Production when constructing [Classical era] wonders [in cities following this religion]"
   ],
   "ru": "Памятник богам",
   "notes": [
    "+15% к производству при создании чудес: Древнейший мир в городах, следующих этой религии",
    "+15% к производству при создании чудес: Античность в городах, следующих этой религии"
   ]
  },
  "One with Nature": {
   "name": "One with Nature",
   "type": "Pantheon",
   "uniques": [
    "[+4 Faith] from every [Natural Wonder]"
   ],
   "ru": "Единение с природой",
   "notes": [
    "+4 веры от каждого: Чудо природы"
   ]
  },
  "Oral Tradition": {
   "name": "Oral Tradition",
   "type": "Pantheon",
   "uniques": [
    "[+1 Culture] from every [Plantation]"
   ],
   "ru": "Устное предание",
   "notes": [
    "+1 культуры от каждого: Плантация"
   ]
  },
  "Religious Idols": {
   "name": "Religious Idols",
   "type": "Pantheon",
   "uniques": [
    "[+1 Culture, +1 Faith] from every [Gold Ore]",
    "[+1 Culture, +1 Faith] from every [Silver]"
   ],
   "ru": "Религиозные идолы",
   "notes": [
    "+1 культуры, +1 веры от каждого: Золотая руда",
    "+1 культуры, +1 веры от каждого: Серебро"
   ]
  },
  "Religious Settlements": {
   "name": "Religious Settlements",
   "type": "Pantheon",
   "uniques": [
    "[-15]% Culture cost of natural border growth [in cities following this religion]"
   ],
   "ru": "Религиозные поселения",
   "notes": [
    "-15% к затратам культуры на естественное расширение границ в городах, следующих этой религии"
   ]
  },
  "Sacred Path": {
   "name": "Sacred Path",
   "type": "Pantheon",
   "uniques": [
    "[+1 Culture] from every [Jungle]"
   ],
   "ru": "Священный путь",
   "notes": [
    "+1 культуры от каждого: Джунгли"
   ]
  },
  "Sacred Waters": {
   "name": "Sacred Waters",
   "type": "Pantheon",
   "uniques": [
    "[+1 Happiness] in cities on [River] tiles"
   ],
   "ru": "Священные воды",
   "notes": [
    "+1 счастья в городах на клетках Река"
   ]
  },
  "Stone Circles": {
   "name": "Stone Circles",
   "type": "Pantheon",
   "uniques": [
    "[+2 Faith] from every [Quarry]"
   ],
   "ru": "Каменные круги",
   "notes": [
    "+2 веры от каждого: Каменоломня"
   ]
  },
  "Asceticism": {
   "name": "Asceticism",
   "type": "Follower",
   "uniques": [
    "[+1 Happiness] from every [Shrine] <in cities with at least [3] [Followers of this Religion]>"
   ],
   "ru": "Аскетизм",
   "notes": [
    "+1 счастья от каждого: Святилище · в городах, имеющих как минимум 3 Последователи этой религии"
   ]
  },
  "Cathedrals": {
   "name": "Cathedrals",
   "type": "Follower",
   "uniques": [
    "May buy [Cathedral] buildings with [Faith] [in cities following this religion]"
   ],
   "ru": "Соборы",
   "notes": [
    "Можно покупать здания: Собор за Вера в городах, следующих этой религии"
   ]
  },
  "Choral Music": {
   "name": "Choral Music",
   "type": "Follower",
   "uniques": [
    "[+2 Culture] from every [Temple] <in cities with at least [5] [Followers of this Religion]>"
   ],
   "ru": "Хоралы",
   "notes": [
    "+2 культуры от каждого: Храм · в городах, имеющих как минимум 5 Последователи этой религии"
   ]
  },
  "Divine inspiration": {
   "name": "Divine inspiration",
   "type": "Follower",
   "uniques": [
    "[+2 Faith] from every [Wonder]"
   ],
   "ru": "Божественное вдохновение",
   "notes": [
    "+2 веры от каждого: Чудо света"
   ]
  },
  "Feed the World": {
   "name": "Feed the World",
   "type": "Follower",
   "uniques": [
    "[+1 Food] from every [Shrine]",
    "[+1 Food] from every [Temple]"
   ],
   "ru": "Накорми мир",
   "notes": [
    "+1 пищи от каждого: Святилище",
    "+1 пищи от каждого: Храм"
   ]
  },
  "Guruship": {
   "name": "Guruship",
   "type": "Follower",
   "uniques": [
    "[+2 Production] [in cities following this religion] <in cities with at least [1] [Specialists]>"
   ],
   "ru": "Наставничество",
   "notes": [
    "+2 производства в городах, следующих этой религии · в городах, имеющих как минимум 1 Специалисты"
   ]
  },
  "Holy Warriors": {
   "name": "Holy Warriors",
   "type": "Follower",
   "uniques": [
    "May buy [{pre-[Industrial era]} {Military} {Land}] units with [Faith] for [2] times their normal Production cost <in [in cities following this religion] cities>"
   ],
   "ru": "Священные воины",
   "notes": [
    "Можно покупать юниты: {pre-[Industrial era]} {Military} {Land} за Вера по стоимости в 2 раз(а) большей стоимости их производства · в в городах, следующих этой религии городах"
   ]
  },
  "Liturgical Drama": {
   "name": "Liturgical Drama",
   "type": "Follower",
   "uniques": [
    "[+1 Faith] from every [Amphitheater] <in cities with at least [3] [Followers of this Religion]>"
   ],
   "ru": "Литургическая драма",
   "notes": [
    "+1 веры от каждого: Амфитеатр · в городах, имеющих как минимум 3 Последователи этой религии"
   ]
  },
  "Monasteries": {
   "name": "Monasteries",
   "type": "Follower",
   "uniques": [
    "May buy [Monastery] buildings for [150] [Faith] [in cities following this religion]"
   ],
   "ru": "Монастыри",
   "notes": [
    "Можно покупать здания: Монастырь за 150 Вера в городах, следующих этой религии"
   ]
  },
  "Mosques": {
   "name": "Mosques",
   "type": "Follower",
   "uniques": [
    "May buy [Mosque] buildings with [Faith] [in cities following this religion]"
   ],
   "ru": "Мечети",
   "notes": [
    "Можно покупать здания: Мечеть за Вера в городах, следующих этой религии"
   ]
  },
  "Pagodas": {
   "name": "Pagodas",
   "type": "Follower",
   "uniques": [
    "May buy [Pagoda] buildings with [Faith] [in cities following this religion]"
   ],
   "ru": "Пагоды",
   "notes": [
    "Можно покупать здания: Пагода за Вера в городах, следующих этой религии"
   ]
  },
  "Peace Gardens": {
   "name": "Peace Gardens",
   "type": "Follower",
   "uniques": [
    "[+2 Happiness] from every [Garden]"
   ],
   "ru": "Сады мира",
   "notes": [
    "+2 счастья от каждого: Сад"
   ]
  },
  "Religious Art": {
   "name": "Religious Art",
   "type": "Follower",
   "uniques": [
    "[+8 Culture] from every [Hermitage]"
   ],
   "ru": "Религиозное искусство",
   "notes": [
    "+8 культуры от каждого: Эрмитаж"
   ]
  },
  "Religious Center": {
   "name": "Religious Center",
   "type": "Follower",
   "uniques": [
    "[+2 Happiness] from every [Temple] <in cities with at least [5] [Followers of this Religion]>"
   ],
   "ru": "Религиозный центр",
   "notes": [
    "+2 счастья от каждого: Храм · в городах, имеющих как минимум 5 Последователи этой религии"
   ]
  },
  "Religious Community": {
   "name": "Religious Community",
   "type": "Follower",
   "uniques": [
    "[+1]% [Production] from every follower, up to [15]%"
   ],
   "ru": "Религиозное сообщество",
   "notes": [
    "+1% Производство от каждого последователя вплоть до 15%"
   ]
  },
  "Swords into Ploughshares": {
   "name": "Swords into Ploughshares",
   "type": "Follower",
   "uniques": [
    "[+15]% growth [in this city] <when not at war>"
   ],
   "ru": "Мечи на орала",
   "notes": [
    "+15% к росту в этом городе · в мирное время"
   ]
  },
  "Ceremonial Burial": {
   "name": "Ceremonial Burial",
   "type": "Founder",
   "uniques": [
    "[+1 Happiness] for each global city following this religion"
   ],
   "ru": "Ритуальное погребение",
   "notes": [
    "+1 счастья за каждый глобальный город, следующий этой религии"
   ]
  },
  "Church Property": {
   "name": "Church Property",
   "type": "Founder",
   "uniques": [
    "[+2 Gold] for each global city following this religion"
   ],
   "ru": "Церковная собственность",
   "notes": [
    "+2 золота за каждый глобальный город, следующий этой религии"
   ]
  },
  "Initiation Rites": {
   "name": "Initiation Rites",
   "type": "Founder",
   "uniques": [
    "[+100 Gold] when a city adopts this religion for the first time <(modified by game speed)>"
   ],
   "ru": "Обряды посвящения",
   "notes": [
    "+100 золота когда город впервые принимает эту религию · (в зависимости от скорости игры)"
   ]
  },
  "Interfaith Dialogue": {
   "name": "Interfaith Dialogue",
   "type": "Founder",
   "uniques": [
    "When spreading religion to a city, gain [10] times the amount of followers of other religions as [Science]"
   ],
   "ru": "Межконфессиональный диалог",
   "notes": [
    "При распространении религии в городе, даёт количество последователей других религий в виде Наука в 10-кратном размере"
   ]
  },
  "Papal Primacy": {
   "name": "Papal Primacy",
   "type": "Founder",
   "uniques": [
    "Resting point for Influence with City-States following this religion [+15]",
    "[-100]% weight to this choice for AI decisions <when number of [Remaining [City-State] Civilizations] is less than [2]>",
    "[-50]% weight to this choice for AI decisions <when number of [Remaining [City-State] Civilizations] is less than [4]>"
   ],
   "ru": "Папское верховенство",
   "notes": [
    "Стандартное значение влияния на города-государства, следующих этой религии +15"
   ]
  },
  "Peace Loving": {
   "name": "Peace Loving",
   "type": "Founder",
   "uniques": [
    "[+1 Happiness] from every [5] global followers [in non-enemy foreign cities]"
   ],
   "ru": "Миролюбие",
   "notes": [
    "+1 счастья за каждые 5 глобальных последователей в чужих невражеских городах"
   ]
  },
  "Pilgrimage": {
   "name": "Pilgrimage",
   "type": "Founder",
   "uniques": [
    "[+2 Faith] for each global city following this religion"
   ],
   "ru": "Паломничество",
   "notes": [
    "+2 веры за каждый глобальный город, следующий этой религии"
   ]
  },
  "Tithe": {
   "name": "Tithe",
   "type": "Founder",
   "uniques": [
    "[+1 Gold] from every [4] global followers [in all cities]"
   ],
   "ru": "Десятина",
   "notes": [
    "+1 золота за каждые 4 глобальных последователей во всех городах"
   ]
  },
  "World Church": {
   "name": "World Church",
   "type": "Founder",
   "uniques": [
    "[+1 Culture] from every [5] global followers [in foreign cities]"
   ],
   "ru": "Всемирная церковь",
   "notes": [
    "+1 культуры за каждые 5 глобальных последователей в чужих городах"
   ]
  },
  "Defender of the Faith": {
   "name": "Defender of the Faith",
   "type": "Enhancer",
   "uniques": [
    "[+20]% Strength <for [All] units> <when fighting in [Friendly Land] tiles>"
   ],
   "ru": "Защитник веры",
   "notes": [
    "+20% к боевой мощи · для юнитов: Все · когда сражается на клетках Дружественная территория"
   ]
  },
  "Holy Order": {
   "name": "Holy Order",
   "type": "Enhancer",
   "uniques": [
    "[Faith] cost of purchasing [Missionary] units [-30]%",
    "[Faith] cost of purchasing [Inquisitor] units [-30]%"
   ],
   "ru": "Святой орден",
   "notes": [
    "-30% к стоимости покупки юнитов: Миссионер за Вера",
    "-30% к стоимости покупки юнитов: Инквизитор за Вера"
   ]
  },
  "Itinerant Preachers": {
   "name": "Itinerant Preachers",
   "type": "Enhancer",
   "uniques": [
    "Religion naturally spreads to cities [+3] tiles away"
   ],
   "ru": "Странствующие проповедники",
   "notes": [
    "Религия распространяется на города естественным образом на +3 клеток дальше"
   ]
  },
  "Just War": {
   "name": "Just War",
   "type": "Enhancer",
   "uniques": [
    "[+20]% Strength <for [All] units> <when fighting in [Enemy Land] tiles>"
   ],
   "ru": "Справедливая война",
   "notes": [
    "+20% к боевой мощи · для юнитов: Все · когда сражается на клетках Вражеская территория"
   ]
  },
  "Messiah": {
   "name": "Messiah",
   "type": "Enhancer",
   "uniques": [
    "[+25]% Spread Religion Strength <for [Great Prophet] units>",
    "[-25]% Faith cost of generating Great Prophet equivalents"
   ],
   "ru": "Мессия",
   "notes": [
    "+25% к религиозной мощи · для юнитов: Великий пророк",
    "-25% к затратам веры на появление Великого пророка"
   ]
  },
  "Missionary Zeal": {
   "name": "Missionary Zeal",
   "type": "Enhancer",
   "uniques": [
    "[+25]% Spread Religion Strength <for [Missionary] units>"
   ],
   "ru": "Миссионерское усердие",
   "notes": [
    "+25% к религиозной мощи · для юнитов: Миссионер"
   ]
  },
  "Religious Texts": {
   "name": "Religious Texts",
   "type": "Enhancer",
   "uniques": [
    "[+34]% Natural religion spread [in all cities]",
    "[+34]% Natural religion spread [in all cities] <after discovering [Printing Press]>"
   ],
   "ru": "Религиозные тексты",
   "notes": [
    "+34% к естественному распространению религии во всех городах",
    "+34% к естественному распространению религии во всех городах · после исследования: Печатный пресс"
   ]
  },
  "Religious Unity": {
   "name": "Religious Unity",
   "type": "Enhancer",
   "uniques": [
    "[+100]% Natural religion spread [in City-State cities]",
    "[-100]% weight to this choice for AI decisions <when number of [Remaining [City-State] Civilizations] is less than [2]>",
    "[-50]% weight to this choice for AI decisions <when number of [Remaining [City-State] Civilizations] is less than [4]>"
   ],
   "ru": "Религиозное единство",
   "notes": [
    "+100% к естественному распространению религии в городах-государствах"
   ]
  },
  "Reliquary": {
   "name": "Reliquary",
   "type": "Enhancer",
   "uniques": [
    "Gain [50] [Faith] <upon expending a [Great Person] unit> <(modified by game speed)>"
   ],
   "ru": "Реликварий",
   "notes": [
    "Даёт 50 Вера · при израсходовании юнита Великий человек · (в зависимости от скорости игры)"
   ]
  }
 },
 "specialists": {
  "Scientist": {
   "name": "Scientist",
   "science": 3,
   "greatPersonPoints": {
    "Great Scientist": 3
   },
   "ru": "Учёный"
  },
  "Merchant": {
   "name": "Merchant",
   "gold": 3,
   "greatPersonPoints": {
    "Great Merchant": 3
   },
   "ru": "Торговец"
  },
  "Artist": {
   "name": "Artist",
   "culture": 2,
   "greatPersonPoints": {
    "Great Artist": 3
   },
   "ru": "Художник"
  },
  "Engineer": {
   "name": "Engineer",
   "production": 2,
   "greatPersonPoints": {
    "Great Engineer": 3
   },
   "ru": "Инженер"
  }
 },
 "quests": {
  "Route": {
   "name": "Route",
   "description": "Build a road to connect your capital to our city.",
   "influence": 50,
   "weightForCityStateType": {
    "Friendly": 2,
    "Hostile": 0.2,
    "Maritime": 1.2,
    "Mercantile": 1.5
   },
   "ru": "Проложите дорогу"
  },
  "Clear Barbarian Camp": {
   "name": "Clear Barbarian Camp",
   "description": "We feel threatened by a Barbarian Camp near our city. Please take care of it.",
   "type": "Global",
   "influence": 50,
   "minimumCivs": 1,
   "weightForCityStateType": {
    "Cultured": 3,
    "Maritime": 3,
    "Mercantile": 3,
    "Militaristic": 9,
    "Religious": 3
   },
   "ru": "Уничтожьте лагерь варваров"
  },
  "Connect Resource": {
   "name": "Connect Resource",
   "description": "In order to make our civilizations stronger, connect [tileResource] to your trade network.",
   "weightForCityStateType": {
    "Maritime": 2,
    "Mercantile": 3
   },
   "ru": "Включите ресурс в торговую сеть"
  },
  "Construct Wonder": {
   "name": "Construct Wonder",
   "description": "We recommend you to start building [wonder] to show the whole world your civilization strength.",
   "weightForCityStateType": {
    "Cultured": 3
   },
   "ru": "Постройте чудо"
  },
  "Acquire Great Person": {
   "name": "Acquire Great Person",
   "description": "Great People can change the course of a Civilization! You will be rewarded for acquiring a new [greatPerson].",
   "weightForCityStateType": {
    "Cultured": 3
   },
   "ru": "Создайте Великого человека"
  },
  "Conquer City State": {
   "name": "Conquer City State",
   "description": "It's time to erase the City-State of [cityState] from the map. You will be greatly rewarded for conquering them!",
   "influence": 80,
   "weightForCityStateType": {
    "Hostile": 2,
    "Friendly": 0.2,
    "Militaristic": 2
   },
   "ru": "Захватите город-государство"
  },
  "Find Player": {
   "name": "Find Player",
   "description": "You have yet to discover where [civName] set up their cities. You will be rewarded for finding their territories.",
   "influence": 35,
   "weightForCityStateType": {
    "Maritime": 3,
    "Mercantile": 2
   },
   "ru": "Найдите игрока"
  },
  "Find Natural Wonder": {
   "name": "Find Natural Wonder",
   "description": "Send your best explorers on a quest to discover Natural Wonders. Nobody knows the location of [naturalWonder] yet.",
   "weightForCityStateType": {
    "Hostile": 0.3,
    "Militaristic": 0.5
   },
   "ru": "Найдите чудо природы"
  },
  "Give Gold": {
   "name": "Give Gold",
   "description": "We are suffering great poverty after being robbed by [civName], and unless we receive a sum of Gold, it's only a matter of time before we collapse.",
   "influence": 20,
   "duration": 30,
   "weightForCityStateType": {
    "Cultured": 3,
    "Maritime": 3,
    "Mercantile": 3.5,
    "Militaristic": 2,
    "Religious": 3
   },
   "ru": "Подарите золото"
  },
  "Pledge to Protect": {
   "name": "Pledge to Protect",
   "description": "We need your protection to stop the aggressions of [civName]. By signing a Pledge of Protection, you'll confirm the bond that ties us.",
   "influence": 20,
   "duration": 30,
   "weightForCityStateType": {
    "Cultured": 3.5,
    "Maritime": 3,
    "Mercantile": 3,
    "Militaristic": 2,
    "Religious": 3
   },
   "ru": "Пообещайте защиту"
  },
  "Contest Culture": {
   "name": "Contest Culture",
   "description": "The civilization with the largest Culture growth will gain a reward.",
   "type": "Global",
   "duration": 30,
   "minimumCivs": 3,
   "weightForCityStateType": {
    "Cultured": 2,
    "Maritime": 0.5,
    "Mercantile": 0.5,
    "Militaristic": 0.5,
    "Religious": 0.5
   },
   "ru": "Состязание культуры"
  },
  "Contest Faith": {
   "name": "Contest Faith",
   "description": "The civilization with the largest Faith growth will gain a reward.",
   "type": "Global",
   "duration": 30,
   "minimumCivs": 3,
   "weightForCityStateType": {
    "Cultured": 0.5,
    "Maritime": 0.5,
    "Mercantile": 0.5,
    "Militaristic": 0.5,
    "Religious": 2
   },
   "ru": "Состязание веры"
  },
  "Contest Technologies": {
   "name": "Contest Technologies",
   "description": "The civilization with the largest number of new Technologies researched will gain a reward.",
   "type": "Global",
   "duration": 30,
   "minimumCivs": 3,
   "weightForCityStateType": {
    "Religious": 0.5
   },
   "ru": "Состязание технологий"
  },
  "Invest": {
   "name": "Invest",
   "description": "Our people are rejoicing thanks to a tourism boom. For a certain amount of time, any Gold donation will yield [50]% extra Influence.",
   "type": "Global",
   "influence": 0,
   "duration": 30,
   "minimumCivs": 2,
   "weightForCityStateType": {
    "Mercantile": 1.5
   },
   "ru": "Инвестируйте"
  },
  "Bully City State": {
   "name": "Bully City State",
   "description": "We are tired of the pretensions of [cityState]. If someone were to put them in their place by Demanding Tribute from them, they would be rewarded.",
   "duration": 30,
   "weightForCityStateType": {
    "Hostile": 2,
    "Irrational": 1.5,
    "Friendly": 0.3
   },
   "ru": "Запугайте город-государство"
  },
  "Denounce Civilization": {
   "name": "Denounce Civilization",
   "description": "We have been forced to pay tribute to [civName]! We need you to tell the world of their ill deeds.",
   "duration": 30,
   "weightForCityStateType": {
    "Cultured": 1.5,
    "Maritime": 2,
    "Mercantile": 1.5,
    "Militaristic": 1.5,
    "Religious": 2.5
   },
   "ru": "Осудите державу"
  },
  "Spread Religion": {
   "name": "Spread Religion",
   "description": "We have heard the tenets of [religionName] and are most curious. Will you send missionaries to teach us about your religion?",
   "weightForCityStateType": {
    "Religious": 3
   },
   "ru": "Распространить религию"
  }
 },
 "terrain": {
  "Ocean": {
   "name": "Ocean",
   "type": "Water",
   "food": 1,
   "gold": 1,
   "movementCost": 1,
   "ru": "Океан"
  },
  "Coast": {
   "name": "Coast",
   "type": "Water",
   "food": 1,
   "gold": 1,
   "movementCost": 1,
   "uniques": [
    "[+2] to Fertility for Map Generation",
    "Considered [Desirable] when determining start locations <on water maps>",
    "Every [60] tiles with this terrain will receive a major deposit of a strategic resource.",
    "Coastal Water"
   ],
   "ru": "Побережье"
  },
  "Grassland": {
   "name": "Grassland",
   "type": "Land",
   "food": 2,
   "movementCost": 1,
   "uniques": [
    "Occurs at temperature between [-0.4] and [0.1] and humidity between [0.2] and [0.4]",
    "Occurs at temperature between [0.1] and [0.2] and humidity between [0.3] and [0.4]",
    "Occurs at temperature between [-0.5] and [0.5] and humidity between [0.6] and [0.8]",
    "Occurs at temperature between [-0.5] and [1] and humidity between [0.9] and [1]",
    "Occurs at temperature between [0.9] and [1] and humidity between [0.2] and [1]",
    "Occurs at temperature between [0.8] and [0.9] and humidity between [0.6] and [1]",
    "Occurs at temperature between [0.7] and [0.8] and humidity between [0.7] and [1]",
    "Occurs at temperature between [0.6] and [0.8] and humidity between [0.4] and [0.6]",
    "[+3] to Fertility for Map Generation",
    "A Region is formed with at least [30]% [Grassland] tiles, with priority [7]",
    "A Region can not contain more [Plains] tiles than [Grassland] tiles",
    "Considered [Desirable] when determining start locations",
    "Considered [Food] when determining start locations <in [Jungle] Regions>",
    "Considered [Food] when determining start locations <in [Forest] Regions>",
    "Considered [Food] when determining start locations <in [Hill] Regions>",
    "Considered [Food] when determining start locations <in [Grassland] Regions>",
    "Considered [Food] when determining start locations <in [Hybrid] Regions>",
    "Every [33] tiles with this terrain will receive a major deposit of a strategic resource."
   ],
   "ru": "Луга"
  },
  "Plains": {
   "name": "Plains",
   "type": "Land",
   "food": 1,
   "production": 1,
   "movementCost": 1,
   "uniques": [
    "Occurs at temperature between [-0.4] and [-0.1] and humidity between [0] and [0.2]",
    "Occurs at temperature between [-0.4] and [0.4] and humidity between [0.4] and [0.6]",
    "Occurs at temperature between [0.4] and [0.5] and humidity between [0.5] and [0.6]",
    "Occurs at temperature between [-0.6] and [0.7] and humidity between [0.8] and [0.9]",
    "Occurs at temperature between [-0.6] and [-0.5] and humidity between [0.9] and [1]",
    "Occurs at temperature between [0.9] and [1] and humidity between [0] and [0.2]",
    "Occurs at temperature between [0.8] and [0.9] and humidity between [0.2] and [0.6]",
    "Occurs at temperature between [0.7] and [0.8] and humidity between [0.3] and [0.4]",
    "Occurs at temperature between [0.6] and [0.8] and humidity between [0.6] and [0.7]",
    "Occurs at temperature between [0.5] and [0.7] and humidity between [0.7] and [0.8]",
    "[+4] to Fertility for Map Generation",
    "A Region is formed with at least [30]% [Plains] tiles, with priority [6]",
    "A Region can not contain more [Grassland] tiles than [Plains] tiles",
    "Considered [Desirable] when determining start locations",
    "Considered [Food] when determining start locations <in [Tundra] Regions>",
    "Considered [Food] when determining start locations <in [Desert] Regions>",
    "Considered [Food] when determining start locations <in [Hill] Regions>",
    "Considered [Food] when determining start locations <in [Plains] Regions>",
    "Considered [Food] when determining start locations <in [Hybrid] Regions>",
    "Every [33] tiles with this terrain will receive a major deposit of a strategic resource."
   ],
   "ru": "Равнины"
  },
  "Tundra": {
   "name": "Tundra",
   "type": "Land",
   "food": 1,
   "movementCost": 1,
   "uniques": [
    "Occurs at temperature between [-0.9] and [-0.6] and humidity between [0.8] and [1]",
    "Occurs at temperature between [-0.8] and [-0.5] and humidity between [0.6] and [0.8]",
    "Occurs at temperature between [-0.7] and [-0.4] and humidity between [0.4] and [0.6]",
    "Occurs at temperature between [-0.6] and [-0.4] and humidity between [0.2] and [0.4]",
    "Occurs at temperature between [-0.5] and [-0.4] and humidity between [0] and [0.2]",
    "[+2] to Fertility for Map Generation",
    "A Region is formed with at least [30]% [Tundra] tiles and [Snow] tiles, with priority [1]",
    "Considered [Food] when determining start locations <in [Tundra] Regions>",
    "Considered [Desirable] when determining start locations <in [Tundra] Regions>",
    "Becomes [Plains] when adjacent to [River]",
    "Every [16] tiles with this terrain will receive a major deposit of a strategic resource."
   ],
   "ru": "Тундра"
  },
  "Desert": {
   "name": "Desert",
   "type": "Land",
   "movementCost": 1,
   "uniques": [
    "Occurs at temperature between [-0.1] and [0.9] and humidity between [0] and [0.2]",
    "Occurs at temperature between [0.1] and [0.8] and humidity between [0.2] and [0.3]",
    "Occurs at temperature between [0.2] and [0.7] and humidity between [0.3] and [0.4]",
    "Occurs at temperature between [0.4] and [0.6] and humidity between [0.4] and [0.5]",
    "Occurs at temperature between [0.5] and [0.6] and humidity between [0.5] and [0.7]",
    "[+1] to Fertility for Map Generation",
    "A Region is formed with at least [25]% [Desert] tiles, with priority [4]",
    "Becomes [Flood plains] when adjacent to [River]",
    "Considered [Undesirable] when determining start locations <in all except [Desert] Regions>",
    "Every [13] tiles with this terrain will receive a major deposit of a strategic resource."
   ],
   "ru": "Пустыня"
  },
  "Lakes": {
   "name": "Lakes",
   "type": "Water",
   "food": 2,
   "gold": 1,
   "uniques": [
    "Fresh water",
    "Considered [Food] when determining start locations",
    "Considered [Desirable] when determining start locations"
   ],
   "ru": "Озёра"
  },
  "Mountain": {
   "name": "Mountain",
   "type": "Land",
   "impassable": true,
   "defenceBonus": 0.25,
   "uniques": [
    "Rough terrain",
    "Has an elevation of [2] for visibility calculations",
    "Occurs in chains at high elevations",
    "Units ending their turn on this terrain take [50] damage",
    "Always Fertility [-2] for Map Generation",
    "Considered [Undesirable] when determining start locations"
   ],
   "ru": "Гора"
  },
  "Snow": {
   "name": "Snow",
   "type": "Land",
   "movementCost": 1,
   "uniques": [
    "Occurs at temperature between [-1] and [-0.9] and humidity between [0] and [1]",
    "Occurs at temperature between [-0.9] and [-0.8] and humidity between [0] and [0.8]",
    "Occurs at temperature between [-0.8] and [-0.7] and humidity between [0] and [0.6]",
    "Occurs at temperature between [-0.7] and [-0.6] and humidity between [0] and [0.4]",
    "Occurs at temperature between [-0.6] and [-0.5] and humidity between [0] and [0.2]",
    "Always Fertility [-1] for Map Generation",
    "Considered [Undesirable] when determining start locations",
    "Becomes [Tundra] when adjacent to [River]",
    "Every [17] tiles with this terrain will receive a major deposit of a strategic resource.",
    "Never receives any resources <in [Hill] tiles>"
   ],
   "ru": "Снег"
  },
  "Hill": {
   "name": "Hill",
   "type": "TerrainFeature",
   "production": 2,
   "movementCost": 2,
   "overrideStats": true,
   "defenceBonus": 0.25,
   "occursOn": [
    "Tundra",
    "Plains",
    "Grassland",
    "Desert",
    "Snow"
   ],
   "uniques": [
    "Rough terrain",
    "[+5] Strength for cities built on this terrain",
    "Has an elevation of [1] for visibility calculations",
    "Occurs in groups around high elevations",
    "[+1] to Fertility for Map Generation",
    "A Region is formed with at least [40]% [Hill] tiles, with priority [5]",
    "Base Terrain on this tile is not counted for Region determination",
    "Starts in regions of this type receive an extra [Sheep]",
    "Considered [Desirable] when determining start locations",
    "Considered [Production] when determining start locations",
    "Every [22] tiles with this terrain will receive a major deposit of a strategic resource."
   ],
   "ru": "Холм"
  },
  "Forest": {
   "name": "Forest",
   "type": "TerrainFeature",
   "production": 1,
   "food": 1,
   "movementCost": 2,
   "overrideStats": true,
   "unbuildable": true,
   "defenceBonus": 0.25,
   "occursOn": [
    "Tundra",
    "Plains",
    "Grassland",
    "Hill"
   ],
   "uniques": [
    "Rough terrain",
    "Vegetation",
    "Provides a one-time bonus of [+30 Production] to the closest city when cut down <(modified by game speed)>",
    "Blocks line-of-sight from tiles at same elevation",
    "[25]% Chance to be destroyed by nukes",
    "A Region is formed with at least [30]% [Forest] tiles, with priority [3]",
    "A Region is formed with at least [35]% [Forest] tiles and [Jungle] tiles, with priority [3]",
    "A Region can not contain more [Jungle] tiles than [Forest] tiles",
    "Considered [Desirable] when determining start locations",
    "Considered [Production] when determining start locations",
    "Considered [Food] when determining start locations <in [Forest] Regions>",
    "Considered [Food] when determining start locations <in [Tundra] Regions>",
    "Every [39] tiles with this terrain will receive a major deposit of a strategic resource."
   ],
   "ru": "Лес"
  },
  "Jungle": {
   "name": "Jungle",
   "type": "TerrainFeature",
   "food": 2,
   "movementCost": 2,
   "overrideStats": true,
   "unbuildable": true,
   "defenceBonus": 0.25,
   "occursOn": [
    "Plains",
    "Grassland"
   ],
   "uniques": [
    "Rough terrain",
    "Vegetation",
    "Blocks line-of-sight from tiles at same elevation",
    "[25]% Chance to be destroyed by nukes",
    "[-1] to Fertility for Map Generation",
    "A Region is formed with at least [30]% [Jungle] tiles, with priority [2]",
    "A Region is formed with at least [35]% [Jungle] tiles and [Forest] tiles, with priority [2]",
    "A Region can not contain more [Forest] tiles than [Jungle] tiles",
    "Considered [Food] when determining start locations <in all except [Grassland] Regions>",
    "Considered [Desirable] when determining start locations <in all except [Grassland] Regions>",
    "Every [33] tiles with this terrain will receive a major deposit of a strategic resource."
   ],
   "ru": "Джунгли"
  },
  "Marsh": {
   "name": "Marsh",
   "type": "TerrainFeature",
   "food": -1,
   "movementCost": 3,
   "unbuildable": true,
   "defenceBonus": -0.15,
   "occursOn": [
    "Grassland"
   ],
   "uniques": [
    "Rare feature",
    "Vegetation",
    "[-2] to Fertility for Map Generation",
    "Every [9] tiles with this terrain will receive a major deposit of a strategic resource."
   ],
   "ru": "Болото"
  },
  "Fallout": {
   "name": "Fallout",
   "type": "TerrainFeature",
   "movementCost": 2,
   "unbuildable": true,
   "uniques": [
    "Nullifies all other stats this tile provides",
    "Doesn't generate naturally"
   ],
   "occursOn": [
    "Grassland",
    "Plains",
    "Desert",
    "Tundra",
    "Snow",
    "Forest",
    "Jungle",
    "Hill",
    "Flood plains",
    "Marsh",
    "Oasis"
   ],
   "defenceBonus": -0.15,
   "ru": "Пустошь"
  },
  "Oasis": {
   "name": "Oasis",
   "type": "TerrainFeature",
   "food": 3,
   "gold": 1,
   "movementCost": 1,
   "unbuildable": true,
   "defenceBonus": -0.1,
   "occursOn": [
    "Desert"
   ],
   "uniques": [
    "Fresh water",
    "Rare feature",
    "Only [All Road] improvements may be built on this tile",
    "Always Fertility [4] for Map Generation",
    "Considered [Food] when determining start locations",
    "Considered [Desirable] when determining start locations"
   ],
   "ru": "Оазис"
  },
  "Flood plains": {
   "name": "Flood plains",
   "type": "TerrainFeature",
   "food": 2,
   "movementCost": 1,
   "defenceBonus": -0.1,
   "occursOn": [
    "Desert"
   ],
   "uniques": [
    "Always Fertility [5] for Map Generation",
    "Considered [Food] when determining start locations",
    "Considered [Desirable] when determining start locations"
   ],
   "ru": "Пойма"
  },
  "Ice": {
   "name": "Ice",
   "type": "TerrainFeature",
   "impassable": true,
   "overrideStats": true,
   "occursOn": [
    "Ocean",
    "Coast"
   ],
   "uniques": [
    "Occurs at temperature between [-1] and [-0.8] and humidity between [0] and [1]",
    "[-1] to Fertility for Map Generation",
    "Considered [Undesirable] when determining start locations"
   ],
   "ru": "Лед"
  },
  "Atoll": {
   "name": "Atoll",
   "type": "TerrainFeature",
   "movementCost": 1,
   "food": 1,
   "production": 1,
   "occursOn": [
    "Coast"
   ],
   "uniques": [
    "Rare feature"
   ],
   "ru": "Атолл"
  },
  "River": {
   "name": "River",
   "type": "TerrainFeature",
   "gold": 1,
   "movementCost": 0,
   "uniques": [
    "Doesn't generate naturally",
    "Excluded from map editor"
   ],
   "ru": "Река"
  },
  "Great Barrier Reef": {
   "name": "Great Barrier Reef",
   "type": "NaturalWonder",
   "food": 2,
   "production": 1,
   "gold": 1,
   "science": 2,
   "occursOn": [
    "Ocean"
   ],
   "uniques": [
    "Must be adjacent to [1] to [6] [Coast] tiles",
    "Must be adjacent to [6] [Water] tiles",
    "Occurs on latitudes from [10] to [70] percent of distance equator to pole",
    "Occurs in groups of [2] to [2] tiles"
   ],
   "turnsInto": "Coast",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Большой Барьерный риф"
  },
  "Old Faithful": {
   "name": "Old Faithful",
   "type": "NaturalWonder",
   "science": 2,
   "happiness": 3,
   "occursOn": [
    "Grassland",
    "Plains",
    "Tundra",
    "Mountain"
   ],
   "uniques": [
    "Must be adjacent to [0] [Coast] tiles",
    "Must be adjacent to [0] to [4] [Mountain] tiles",
    "Must be adjacent to [3] to [6] [Elevated] tiles",
    "Must be adjacent to [0] to [3] [Desert] tiles",
    "Must be adjacent to [0] to [3] [Tundra] tiles"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Старый служака"
  },
  "El Dorado": {
   "name": "El Dorado",
   "type": "NaturalWonder",
   "culture": 5,
   "overrideStats": true,
   "occursOn": [
    "Plains"
   ],
   "turnsInto": "Plains",
   "impassable": true,
   "unbuildable": true,
   "uniques": [
    "Must be adjacent to [0] [Coast] tiles",
    "Must be adjacent to [1] to [6] [Jungle] tiles",
    "Grants [+500 Gold] to the first civilization to discover it"
   ],
   "weight": 2,
   "ru": "Эльдорадо"
  },
  "Fountain of Youth": {
   "name": "Fountain of Youth",
   "type": "NaturalWonder",
   "happiness": 10,
   "overrideStats": true,
   "occursOn": [
    "Plains"
   ],
   "turnsInto": "Plains",
   "impassable": true,
   "unbuildable": true,
   "uniques": [
    "Must be adjacent to [0] [Coast] tiles",
    "Grants [Rejuvenation] ([all healing effects doubled]) to adjacent [{Military} {Land}] units for the rest of the game",
    "Tile provides yield without assigned population"
   ],
   "weight": 1,
   "ru": "Фонтан вечной молодости"
  },
  "Grand Mesa": {
   "name": "Grand Mesa",
   "type": "NaturalWonder",
   "production": 2,
   "gold": 3,
   "occursOn": [
    "Plains",
    "Desert",
    "Tundra"
   ],
   "uniques": [
    "Must be adjacent to [0] [Coast] tiles",
    "Must be adjacent to [0] [Grassland] tiles",
    "Must be adjacent to [2] to [6] [Hill] tiles",
    "Must be adjacent to [0] to [2] [Mountain] tiles"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Гранд-Меса"
  },
  "Mount Fuji": {
   "name": "Mount Fuji",
   "type": "NaturalWonder",
   "gold": 2,
   "culture": 3,
   "faith": 3,
   "occursOn": [
    "Grassland",
    "Plains"
   ],
   "uniques": [
    "Must be adjacent to [0] [Coast] tiles",
    "Must be adjacent to [0] [Tundra] tiles",
    "Must be adjacent to [0] [Desert] tiles",
    "Must be adjacent to [0] [Mountain] tiles",
    "Must be adjacent to [0] [Marsh] tiles",
    "Must be adjacent to [0] to [2] [Hill] tiles",
    "Must not be on [1] largest landmasses"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Гора Фудзияма"
  },
  "Krakatoa": {
   "name": "Krakatoa",
   "type": "NaturalWonder",
   "science": 5,
   "occursOn": [
    "Ocean"
   ],
   "uniques": [
    "Must be adjacent to [1] to [6] [Coast] tiles",
    "Must be adjacent to [0] [Ice] tiles",
    "Neighboring tiles will convert to [Coast]"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Кракатау"
  },
  "Rock of Gibraltar": {
   "name": "Rock of Gibraltar",
   "type": "NaturalWonder",
   "food": 2,
   "gold": 5,
   "occursOn": [
    "Grassland"
   ],
   "uniques": [
    "Must be adjacent to [1] to [5] [Coast] tiles",
    "Must be adjacent to [1] [Mountain] tiles",
    "Neighboring tiles will convert to [Coast] <in tiles without [Mountain]>"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Гибралтарская скала"
  },
  "Cerro de Potosi": {
   "name": "Cerro de Potosi",
   "type": "NaturalWonder",
   "gold": 10,
   "occursOn": [
    "Plains",
    "Mountain"
   ],
   "uniques": [
    "Must be adjacent to [0] [Coast] tiles",
    "Must be adjacent to [1] to [6] [Hill] tiles"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 5,
   "ru": "Серро-де-Потоси"
  },
  "Barringer Crater": {
   "name": "Barringer Crater",
   "type": "NaturalWonder",
   "gold": 2,
   "science": 3,
   "occursOn": [
    "Desert",
    "Tundra"
   ],
   "uniques": [
    "Must be adjacent to [0] [Coast] tiles",
    "Must be adjacent to [0] [Grassland] tiles",
    "Must be adjacent to [0] to [2] [Mountain] tiles",
    "Must be adjacent to [0] to [4] [Elevated] tiles"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Аризонский кратер"
  },
  "Mount Kailash": {
   "name": "Mount Kailash",
   "type": "NaturalWonder",
   "faith": 6,
   "happiness": 2,
   "occursOn": [
    "Plains",
    "Grassland"
   ],
   "uniques": [
    "Must be adjacent to [0] [Coast] tiles",
    "Must be adjacent to [0] [Marsh] tiles",
    "Must be adjacent to [0] to [1] [Desert] tiles",
    "Must be adjacent to [4] to [6] [Elevated] tiles"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Гора Кайлас"
  },
  "Mount Sinai": {
   "name": "Mount Sinai",
   "type": "NaturalWonder",
   "faith": 8,
   "occursOn": [
    "Desert",
    "Plains"
   ],
   "uniques": [
    "Must be adjacent to [0] [Coast] tiles",
    "Must be adjacent to [0] [Grassland] tiles",
    "Must be adjacent to [0] [Tundra] tiles",
    "Must be adjacent to [0] [Marsh] tiles",
    "Must be adjacent to [3] to [6] [Desert] tiles"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Гора Синай"
  },
  "Sri Pada": {
   "name": "Sri Pada",
   "type": "NaturalWonder",
   "food": 2,
   "faith": 4,
   "happiness": 2,
   "occursOn": [
    "Plains",
    "Grassland"
   ],
   "uniques": [
    "Must be adjacent to [0] [Tundra] tiles",
    "Must be adjacent to [0] [Desert] tiles",
    "Must be adjacent to [0] [Marsh] tiles",
    "Must not be on [1] largest landmasses"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Шри Пада"
  },
  "Uluru": {
   "name": "Uluru",
   "type": "NaturalWonder",
   "food": 2,
   "faith": 6,
   "occursOn": [
    "Plains",
    "Desert"
   ],
   "uniques": [
    "Must be adjacent to [0] [Coast] tiles",
    "Must be adjacent to [0] [Grassland] tiles",
    "Must be adjacent to [0] [Tundra] tiles",
    "Must be adjacent to [0] [Marsh] tiles",
    "Must be adjacent to [3] to [6] [Plains] tiles"
   ],
   "turnsInto": "Mountain",
   "impassable": true,
   "unbuildable": true,
   "weight": 10,
   "ru": "Улуру"
  }
 },
 "policies": {
  "Tradition": {
   "name": "Tradition",
   "era": "Ancient era",
   "uniques": [
    "[+3 Culture] [in capital]",
    "[-25]% Culture cost of natural border growth [in all cities]"
   ],
   "ru": "Традиция",
   "branch": "Tradition",
   "notes": [
    "+3 культуры в столице",
    "-25% к затратам культуры на естественное расширение границ во всех городах"
   ]
  },
  "Aristocracy": {
   "name": "Aristocracy",
   "uniques": [
    "[+15]% Production when constructing [All] wonders [in all cities]",
    "[+1 Happiness] per [10] population [in all cities]"
   ],
   "row": 1,
   "column": 1,
   "ru": "Аристократия",
   "branch": "Tradition",
   "era": "Ancient era",
   "notes": [
    "+15% к производству при создании чудес: Все во всех городах",
    "+1 счастья за каждые 10 населения во всех городах"
   ]
  },
  "Legalism": {
   "name": "Legalism",
   "uniques": [
    "Provides the cheapest [Culture] building in your first [4] cities for free"
   ],
   "row": 1,
   "column": 3,
   "ru": "Легализм",
   "branch": "Tradition",
   "era": "Ancient era",
   "notes": [
    "Самое дешёвое здание типа Культура появляется в ваших первых 4 городах"
   ]
  },
  "Oligarchy": {
   "name": "Oligarchy",
   "uniques": [
    "Units in cities cost no Maintenance",
    "[+50]% Strength for cities <with a garrison> <when attacking>",
    "[-100]% weight to this choice for AI decisions"
   ],
   "row": 1,
   "column": 5,
   "ru": "Олигархия",
   "branch": "Tradition",
   "era": "Ancient era",
   "notes": [
    "Гарнизоны в городах содержатся бесплатно",
    "+50% к мощи городов · с гарнизоном · когда атакует"
   ]
  },
  "Landed Elite": {
   "name": "Landed Elite",
   "uniques": [
    "[+10]% growth [in capital]",
    "[+2 Food] [in capital]"
   ],
   "requires": [
    "Legalism"
   ],
   "row": 2,
   "column": 2,
   "ru": "Землевладельческая Элита",
   "branch": "Tradition",
   "era": "Ancient era",
   "notes": [
    "+10% к росту в столице",
    "+2 пищи в столице"
   ]
  },
  "Monarchy": {
   "name": "Monarchy",
   "uniques": [
    "[+1 Gold, +1 Happiness] per [2] population [in capital]"
   ],
   "requires": [
    "Legalism"
   ],
   "row": 2,
   "column": 4,
   "ru": "Монархия",
   "branch": "Tradition",
   "era": "Ancient era",
   "notes": [
    "+1 золота, +1 счастья за каждые 2 населения в столице"
   ]
  },
  "Tradition Complete": {
   "name": "Tradition Complete",
   "uniques": [
    "[+15]% growth [in all cities]",
    "Provides a [Aqueduct] in your first [4] cities for free",
    "Get the leader title of [Lord [leaderName]]"
   ],
   "ru": "Традиция Завершена",
   "branch": "Tradition",
   "era": "Ancient era",
   "notes": [
    "+15% к росту во всех городах",
    "Акведук появляется в ваших первых 4 городах"
   ]
  },
  "Liberty": {
   "name": "Liberty",
   "era": "Ancient era",
   "uniques": [
    "[+1 Culture] [in all cities]"
   ],
   "ru": "Воля",
   "branch": "Liberty",
   "notes": [
    "+1 культуры во всех городах"
   ]
  },
  "Republic": {
   "name": "Republic",
   "uniques": [
    "[+1 Production] [in all cities]",
    "[+5]% Production when constructing [All] buildings [in all cities]"
   ],
   "row": 1,
   "column": 1,
   "ru": "Республика",
   "branch": "Liberty",
   "era": "Ancient era",
   "notes": [
    "+1 производства во всех городах",
    "+5% к производству при создании построек: Все во всех городах"
   ]
  },
  "Citizenship": {
   "name": "Citizenship",
   "uniques": [
    "Can build [all] improvements at a [+25]% rate",
    "Free [Worker] appears",
    "[-100]% weight to this choice for AI decisions"
   ],
   "row": 1,
   "column": 4,
   "ru": "Гражданство",
   "branch": "Liberty",
   "era": "Ancient era",
   "notes": [
    "Может строить все улучшения клеток с +25% скоростью",
    "Появляется бесплатный юнит: Рабочий"
   ]
  },
  "Collective Rule": {
   "name": "Collective Rule",
   "uniques": [
    "[+50]% Production when constructing [Settler] units [in capital]",
    "Free [Settler] appears"
   ],
   "requires": [
    "Republic"
   ],
   "row": 2,
   "column": 1,
   "ru": "Совместное Управление",
   "branch": "Liberty",
   "era": "Ancient era",
   "notes": [
    "+50% к производству при создании юнитов: Поселенец в столице",
    "Появляется бесплатный юнит: Поселенец"
   ]
  },
  "Representation": {
   "name": "Representation",
   "uniques": [
    "Each city founded increases culture cost of policies [33]% less than normal",
    "Empire enters golden age"
   ],
   "requires": [
    "Citizenship"
   ],
   "row": 2,
   "column": 3,
   "ru": "Представительство",
   "branch": "Liberty",
   "era": "Ancient era",
   "notes": [
    "Каждый основанный город увеличивает затраты на принятие общественных институтов на 33% меньше чем обычно",
    "Империя вступает в золотой век"
   ]
  },
  "Meritocracy": {
   "name": "Meritocracy",
   "uniques": [
    "[+1 Happiness] [in all cities connected to capital]",
    "[-5]% Unhappiness from [Population] [in all non-occupied cities]",
    "[-100]% weight to this choice for AI decisions"
   ],
   "requires": [
    "Citizenship"
   ],
   "row": 2,
   "column": 5,
   "ru": "Меритократия",
   "branch": "Liberty",
   "era": "Ancient era",
   "notes": [
    "+1 счастья во всех городах, связанных со столицей",
    "-5% к недовольству от Население во всех неоккупированных городах"
   ]
  },
  "Liberty Complete": {
   "name": "Liberty Complete",
   "uniques": [
    "Free Great Person",
    "Get the leader title of [Consul [leaderName]]"
   ],
   "ru": "Воля Завершена",
   "branch": "Liberty",
   "era": "Ancient era",
   "notes": [
    "Бесплатный Великий человек"
   ]
  },
  "Honor": {
   "name": "Honor",
   "era": "Ancient era",
   "uniques": [
    "[+33]% Strength <vs [Barbarian] units>",
    "Earn [100]% of killed [Barbarian] unit's [Strength] as [Culture]",
    "Notified of new Barbarian encampments"
   ],
   "ru": "Честь",
   "branch": "Honor",
   "notes": [
    "+33% к боевой мощи · против юнитов: Варварские",
    "Получает 100% Мощь уничтоженного Варварские юнита в виде Культура",
    "Оповещает о новых лагерях варваров"
   ]
  },
  "Warrior Code": {
   "name": "Warrior Code",
   "uniques": [
    "[+15]% Production when constructing [Melee] units [in all cities]",
    "Free [Great General] appears"
   ],
   "row": 1,
   "column": 2,
   "ru": "Военная Присяга",
   "branch": "Honor",
   "era": "Ancient era",
   "notes": [
    "+15% к производству при создании юнитов: Ближнебойный во всех городах",
    "Появляется бесплатный юнит: Великий полководец"
   ]
  },
  "Discipline": {
   "name": "Discipline",
   "uniques": [
    "[+15]% Strength <for [Melee] units> <when adjacent to a [Melee] unit>"
   ],
   "row": 1,
   "column": 4,
   "ru": "Дисциплина",
   "branch": "Honor",
   "era": "Ancient era",
   "notes": [
    "+15% к боевой мощи · для юнитов: Ближнебойный · когда рядом находится юнит: Ближнебойный"
   ]
  },
  "Military Tradition": {
   "name": "Military Tradition",
   "uniques": [
    "[+50]% XP gained from combat <for [Military] units>"
   ],
   "requires": [
    "Warrior Code"
   ],
   "row": 2,
   "column": 2,
   "ru": "Военные Традиции",
   "branch": "Honor",
   "era": "Ancient era",
   "notes": [
    "Бой приносит +50% опыта · для юнитов: Военный"
   ]
  },
  "Military Caste": {
   "name": "Military Caste",
   "uniques": [
    "[+1 Happiness, +2 Culture] [in all cities with a garrison]"
   ],
   "requires": [
    "Discipline"
   ],
   "row": 2,
   "column": 4,
   "ru": "Военная Каста",
   "branch": "Honor",
   "era": "Ancient era",
   "notes": [
    "+1 счастья, +2 культуры во всех городах с гарнизоном"
   ]
  },
  "Professional Army": {
   "name": "Professional Army",
   "uniques": [
    "[-33]% Gold cost of upgrading <for [Military] units>",
    "[+1 Happiness] from every [Walls]",
    "[+1 Happiness] from every [Castle]",
    "[+1 Happiness] from every [Arsenal]",
    "[+1 Happiness] from every [Military Base]"
   ],
   "requires": [
    "Military Caste"
   ],
   "row": 3,
   "column": 4,
   "ru": "Профессиональная Армия",
   "branch": "Honor",
   "era": "Ancient era",
   "notes": [
    "-33% к затратам золота на модернизацию · для юнитов: Военный",
    "+1 счастья от каждого: Стены",
    "+1 счастья от каждого: Замок",
    "+1 счастья от каждого: Арсенал",
    "+1 счастья от каждого: Военная база"
   ]
  },
  "Honor Complete": {
   "name": "Honor Complete",
   "uniques": [
    "Earn [10]% of killed [Military] unit's [Cost] as [Gold]",
    "Get the leader title of [[leaderName] the Great]"
   ],
   "ru": "Честь Завершена",
   "branch": "Honor",
   "era": "Ancient era",
   "notes": [
    "Получает 10% Стоимость уничтоженного Военный юнита в виде Золото"
   ]
  },
  "Piety": {
   "name": "Piety",
   "era": "Classical era",
   "uniques": [
    "[+100]% Production when constructing [Shrine] buildings [in all cities]",
    "[+100]% Production when constructing [Temple] buildings [in all cities]",
    "Only available <before adopting [Rationalism]>",
    "[-100]% weight to this choice for AI decisions <when religion is disabled>"
   ],
   "ru": "Набожность",
   "branch": "Piety",
   "notes": [
    "+100% к производству при создании построек: Святилище во всех городах",
    "+100% к производству при создании построек: Храм во всех городах",
    "Доступно только · до принятия: Рационализм"
   ]
  },
  "Organized Religion": {
   "name": "Organized Religion",
   "uniques": [
    "[+1 Faith] from every [Shrine]",
    "[+1 Faith] from every [Temple]"
   ],
   "row": 1,
   "column": 2,
   "ru": "Организованная Религия",
   "branch": "Piety",
   "era": "Classical era",
   "notes": [
    "+1 веры от каждого: Святилище",
    "+1 веры от каждого: Храм"
   ]
  },
  "Mandate Of Heaven": {
   "name": "Mandate Of Heaven",
   "uniques": [
    "[50]% of excess happiness converted to [Culture]"
   ],
   "row": 1,
   "column": 5,
   "ru": "Небесный Мандат",
   "branch": "Piety",
   "era": "Classical era",
   "notes": [
    "50% от излишек счастья превращается в Культура"
   ]
  },
  "Theocracy": {
   "name": "Theocracy",
   "uniques": [
    "[+10]% [Gold] from every [Temple]"
   ],
   "requires": [
    "Organized Religion"
   ],
   "row": 2,
   "column": 1,
   "ru": "Теократия",
   "branch": "Piety",
   "era": "Classical era",
   "notes": [
    "+10% Золото от каждого: Храм"
   ]
  },
  "Reformation": {
   "name": "Reformation",
   "uniques": [
    "[+33]% [Culture] [in all cities with a world wonder]",
    "Empire enters golden age"
   ],
   "requires": [
    "Organized Religion"
   ],
   "row": 2,
   "column": 3,
   "ru": "Реформация",
   "branch": "Piety",
   "era": "Classical era",
   "notes": [
    "+33% Культура во всех городах с чудом света",
    "Империя вступает в золотой век"
   ]
  },
  "Free Religion": {
   "name": "Free Religion",
   "uniques": [
    "[-10]% Culture cost of adopting new Policies"
   ],
   "requires": [
    "Mandate Of Heaven",
    "Reformation"
   ],
   "row": 3,
   "column": 4,
   "ru": "Веротерпимость",
   "branch": "Piety",
   "era": "Classical era",
   "notes": [
    "-10% к затратам культуры на принятие новых общественных институтов"
   ]
  },
  "Piety Complete": {
   "name": "Piety Complete",
   "uniques": [
    "[Faith] cost of purchasing items in cities [-20]%",
    "[+3 Gold, +3 Culture] from every [Holy site]",
    "Get the leader title of [[leaderName] the Pious]"
   ],
   "ru": "Набожность Завершена",
   "branch": "Piety",
   "era": "Classical era",
   "notes": [
    "-20% к стоимости покупок в городах за Вера",
    "+3 золота, +3 культуры от каждого: Святыня"
   ]
  },
  "Patronage": {
   "name": "Patronage",
   "era": "Medieval era",
   "uniques": [
    "[-25]% City-State Influence degradation",
    "[-100]% weight to this choice for AI decisions <when number of [Remaining [City-State] Civilizations] is less than [2]>"
   ],
   "ru": "Меценатство",
   "branch": "Patronage",
   "notes": [
    "-25% к снижению влияния на город-государство"
   ]
  },
  "Philantropy": {
   "name": "Philantropy",
   "uniques": [
    "Gifts of Gold to City-States generate [25]% more Influence"
   ],
   "row": 1,
   "column": 2,
   "ru": "Филантропия",
   "branch": "Patronage",
   "era": "Medieval era",
   "notes": [
    "Подарки золотом городам-государствам приносят на 25% больше влияния"
   ]
  },
  "Aesthetics": {
   "name": "Aesthetics",
   "uniques": [
    "Resting point for Influence with City-States is increased by [20]"
   ],
   "row": 1,
   "column": 4,
   "ru": "Эстетика",
   "branch": "Patronage",
   "era": "Medieval era",
   "notes": [
    "Стандартное значение влияния на города-государства увеличено на 20"
   ]
  },
  "Scholasticism": {
   "name": "Scholasticism",
   "uniques": [
    "Allied City-States provide [Science] equal to [25]% of what they produce for themselves"
   ],
   "requires": [
    "Philantropy"
   ],
   "row": 2,
   "column": 2,
   "ru": "Схоластика",
   "branch": "Patronage",
   "era": "Medieval era",
   "notes": [
    "Союзные города-государства дают 25% от производимого ими Наука"
   ]
  },
  "Cultural Diplomacy": {
   "name": "Cultural Diplomacy",
   "uniques": [
    "[+100]% resources gifted by City-States",
    "[+50]% Happiness from luxury resources gifted by City-States"
   ],
   "requires": [
    "Scholasticism"
   ],
   "row": 3,
   "column": 2,
   "ru": "Культурная Дипломатия",
   "branch": "Patronage",
   "era": "Medieval era",
   "notes": [
    "+100% к количеству ресурсов, поступающих из городов-государств",
    "+50% к счастью от редких ресурсов, поступающих из городов-государств"
   ]
  },
  "Educated Elite": {
   "name": "Educated Elite",
   "requires": [
    "Scholasticism",
    "Aesthetics"
   ],
   "uniques": [
    "Allied City-States will occasionally gift Great People"
   ],
   "row": 3,
   "column": 4,
   "ru": "Образованная Элита",
   "branch": "Patronage",
   "era": "Medieval era",
   "notes": [
    "Союзные города-государства иногда будут дарить Великих людей"
   ]
  },
  "Patronage Complete": {
   "name": "Patronage Complete",
   "uniques": [
    "Influence of all other civilizations with all city-states degrades [33]% faster",
    "Triggers the following global alert: [Our influence with City-States has started dropping faster!]",
    "Get the leader title of [[leaderName] the Enlightened]"
   ],
   "ru": "Меценатство Завершено",
   "branch": "Patronage",
   "era": "Medieval era",
   "notes": [
    "Влияние других цивилизаций на города-государства уменьшается на 33% быстрее",
    "Вызывает глобальное оповещение: Наше влияние на города-государства стало уменьшаться быстрее!"
   ]
  },
  "Commerce": {
   "name": "Commerce",
   "era": "Medieval era",
   "uniques": [
    "[+25]% [Gold] [in capital]"
   ],
   "ru": "Коммерция",
   "branch": "Commerce",
   "notes": [
    "+25% Золото в столице"
   ]
  },
  "Naval Tradition": {
   "name": "Naval Tradition",
   "uniques": [
    "[+1] Movement <for [{Military} {Water}] units>",
    "[+1] Sight <for [{Military} {Water}] units>",
    "Free [Great Admiral] appears",
    "[+2] Movement <for [Great Admiral] units>"
   ],
   "row": 1,
   "column": 2,
   "ru": "Морские Традиции",
   "branch": "Commerce",
   "era": "Medieval era",
   "notes": [
    "+1 к передвижению · для юнитов: {Military} {Water}",
    "+1 к радиусу обзора · для юнитов: {Military} {Water}",
    "Появляется бесплатный юнит: Великий адмирал",
    "+2 к передвижению · для юнитов: Великий адмирал"
   ]
  },
  "Trade Unions": {
   "name": "Trade Unions",
   "uniques": [
    "[-33]% maintenance on road & railroads",
    "[+1 Gold] from every [Harbor]",
    "[+1 Gold] from every [Seaport]"
   ],
   "row": 1,
   "column": 4,
   "ru": "Торговые Союзы",
   "branch": "Commerce",
   "era": "Medieval era",
   "notes": [
    "-33% к стоимости обслуживания дорог и железных дорог",
    "+1 золота от каждого: Гавань",
    "+1 золота от каждого: Морской порт"
   ]
  },
  "Merchant Navy": {
   "name": "Merchant Navy",
   "uniques": [
    "[+3 Production] [in all coastal cities]"
   ],
   "requires": [
    "Naval Tradition"
   ],
   "row": 2,
   "column": 2,
   "ru": "Торговый Флот",
   "branch": "Commerce",
   "era": "Medieval era",
   "notes": [
    "+3 производства во всех прибрежных городах"
   ]
  },
  "Mercantilism": {
   "name": "Mercantilism",
   "uniques": [
    "[Gold] cost of purchasing items in cities [-25]%",
    "[+1 Science] from every [Mint]",
    "[+1 Science] from every [Market]",
    "[+1 Science] from every [Bank]",
    "[+1 Science] from every [Stock Exchange]"
   ],
   "requires": [
    "Trade Unions"
   ],
   "row": 2,
   "column": 4,
   "ru": "Меркантилизм",
   "branch": "Commerce",
   "era": "Medieval era",
   "notes": [
    "-25% к стоимости покупок в городах за Золото",
    "+1 науки от каждого: Монетный двор",
    "+1 науки от каждого: Рынок",
    "+1 науки от каждого: Банк",
    "+1 науки от каждого: Биржа"
   ]
  },
  "Protectionism": {
   "name": "Protectionism",
   "uniques": [
    "[+2] Happiness from each type of luxury resource"
   ],
   "requires": [
    "Mercantilism"
   ],
   "row": 3,
   "column": 4,
   "ru": "Протекционизм",
   "branch": "Commerce",
   "era": "Medieval era",
   "notes": [
    "+2 счастья за каждый вид редкого ресурса"
   ]
  },
  "Commerce Complete": {
   "name": "Commerce Complete",
   "uniques": [
    "[+1 Gold] from every [Trading post]",
    "[+100]% Gold from Great Merchant trade missions",
    "May buy [Great Merchant] units for [1000] [Faith] [in all cities in which the majority religion is a major religion] at an increasing price ([500]) <starting from the [Industrial era]>",
    "Get the leader title of [Doge [leaderName]]"
   ],
   "ru": "Коммерция Завершена",
   "branch": "Commerce",
   "era": "Medieval era",
   "notes": [
    "+1 золота от каждого: Торговый пост",
    "На +100% больше золота от сделок Великого торговца",
    "Можно покупать юниты: Великий торговец за 1000 Вера во всех городах, в которых большинство исповедует доминирующую религию по возрастающей стоимости (500) · начиная с эпохи: Новейшее время"
   ]
  },
  "Rationalism": {
   "name": "Rationalism",
   "era": "Renaissance era",
   "uniques": [
    "[+15]% [Science] <while the empire is happy>",
    "Only available <before adopting [Piety]>"
   ],
   "ru": "Рационализм",
   "branch": "Rationalism",
   "notes": [
    "+15% Наука · когда цивилизация счастлива",
    "Доступно только · до принятия: Набожность"
   ]
  },
  "Secularism": {
   "name": "Secularism",
   "uniques": [
    "[+2 Science] from every specialist [in all cities]"
   ],
   "row": 1,
   "column": 2,
   "ru": "Секуляризм",
   "branch": "Rationalism",
   "era": "Renaissance era",
   "notes": [
    "+2 науки от каждого специалиста во всех городах"
   ]
  },
  "Humanism": {
   "name": "Humanism",
   "uniques": [
    "[+1 Happiness] from every [University]",
    "[+1 Happiness] from every [Observatory]",
    "[+1 Happiness] from every [Public School]",
    "[-50]% weight to this choice for AI decisions"
   ],
   "row": 1,
   "column": 4,
   "ru": "Гуманизм",
   "branch": "Rationalism",
   "era": "Renaissance era",
   "notes": [
    "+1 счастья от каждого: Университет",
    "+1 счастья от каждого: Обсерватория",
    "+1 счастья от каждого: Школа"
   ]
  },
  "Free Thought": {
   "name": "Free Thought",
   "uniques": [
    "[+1 Science] from every [Trading post]",
    "[+17]% [Science] from every [University]"
   ],
   "requires": [
    "Secularism"
   ],
   "row": 2,
   "column": 2,
   "ru": "Свободомыслие",
   "branch": "Rationalism",
   "era": "Renaissance era",
   "notes": [
    "+1 науки от каждого: Торговый пост",
    "+17% Наука от каждого: Университет"
   ]
  },
  "Sovereignty": {
   "name": "Sovereignty",
   "uniques": [
    "[+1 Gold] from all [Science] buildings"
   ],
   "requires": [
    "Humanism"
   ],
   "row": 2,
   "column": 4,
   "ru": "Суверенитет",
   "branch": "Rationalism",
   "era": "Renaissance era",
   "notes": [
    "+1 золота со всех построек Наука"
   ]
  },
  "Scientific Revolution": {
   "name": "Scientific Revolution",
   "uniques": [
    "Science gained from research agreements [+50]%",
    "[-100]% weight to this choice for AI decisions"
   ],
   "requires": [
    "Free Thought"
   ],
   "row": 3,
   "column": 2,
   "ru": "Научная Революция",
   "branch": "Rationalism",
   "era": "Renaissance era",
   "notes": [
    "+50% к науки от договора об исследовании"
   ]
  },
  "Rationalism Complete": {
   "name": "Rationalism Complete",
   "uniques": [
    "[2] Free Technologies",
    "May buy [Great Scientist] units for [1000] [Faith] [in all cities in which the majority religion is a major religion] at an increasing price ([500]) <starting from the [Industrial era]>",
    "Get the leader title of [[leaderName] the Wise]"
   ],
   "ru": "Рационализм Завершен",
   "branch": "Rationalism",
   "era": "Renaissance era",
   "notes": [
    "2 бесплатных технологий",
    "Можно покупать юниты: Великий учёный за 1000 Вера во всех городах, в которых большинство исповедует доминирующую религию по возрастающей стоимости (500) · начиная с эпохи: Новейшее время"
   ]
  },
  "Freedom": {
   "name": "Freedom",
   "era": "Industrial era",
   "uniques": [
    "[+25]% Great Person generation [in all cities]",
    "Only available <before adopting [Autocracy]>",
    "Only available <before adopting [Order]>"
   ],
   "ru": "Свобода",
   "branch": "Freedom",
   "notes": [
    "+25% к скорости появления Великих людей во всех городах",
    "Доступно только · до принятия: Автократия",
    "Доступно только · до принятия: Порядок"
   ]
  },
  "Constitution": {
   "name": "Constitution",
   "uniques": [
    "[+2 Culture] from every [Wonder]",
    "[-100]% weight to this choice for AI decisions"
   ],
   "row": 1,
   "column": 1,
   "ru": "Конституция",
   "branch": "Freedom",
   "era": "Industrial era",
   "notes": [
    "+2 культуры от каждого: Чудо света"
   ]
  },
  "Universal Suffrage": {
   "name": "Universal Suffrage",
   "uniques": [
    "[+33]% Strength for cities <when defending>",
    "[-100]% weight to this choice for AI decisions"
   ],
   "row": 1,
   "column": 3,
   "ru": "Всеобщее Избирательное Право",
   "branch": "Freedom",
   "era": "Industrial era",
   "notes": [
    "+33% к мощи городов · когда защищается"
   ]
  },
  "Civil Society": {
   "name": "Civil Society",
   "uniques": [
    "[-50]% Food consumption by [Specialists] [in all cities]"
   ],
   "row": 1,
   "column": 5,
   "ru": "Гражданское Общество",
   "branch": "Freedom",
   "era": "Industrial era",
   "notes": [
    "-50% потребления еды Специалисты во всех городах"
   ]
  },
  "Free Speech": {
   "name": "Free Speech",
   "uniques": [
    "[8] units cost no maintenance"
   ],
   "requires": [
    "Constitution"
   ],
   "row": 2,
   "column": 1,
   "ru": "Свобода Слова",
   "branch": "Freedom",
   "era": "Industrial era",
   "notes": [
    "8 юнитов содержатся бесплатно"
   ]
  },
  "Democracy": {
   "name": "Democracy",
   "uniques": [
    "[-50]% Unhappiness from [Specialists] [in all cities]"
   ],
   "requires": [
    "Civil Society"
   ],
   "row": 2,
   "column": 5,
   "ru": "Демократия",
   "branch": "Freedom",
   "era": "Industrial era",
   "notes": [
    "-50% к недовольству от Специалисты во всех городах"
   ]
  },
  "Freedom Complete": {
   "name": "Freedom Complete",
   "uniques": [
    "[+100]% Yield from every [Great Improvement]",
    "[+50]% Golden Age length",
    "May buy [Great Artist] units for [1000] [Faith] [in all cities in which the majority religion is a major religion] at an increasing price ([500]) <starting from the [Industrial era]>",
    "Get the leader title of [President [leaderName]]"
   ],
   "ru": "Свобода Завершена",
   "branch": "Freedom",
   "era": "Industrial era",
   "notes": [
    "+100% к доходу от каждого: Великое улучшение",
    "+50% к продолжительности золотого века",
    "Можно покупать юниты: Великий художник за 1000 Вера во всех городах, в которых большинство исповедует доминирующую религию по возрастающей стоимости (500) · начиная с эпохи: Новейшее время"
   ]
  },
  "Autocracy": {
   "name": "Autocracy",
   "era": "Industrial era",
   "uniques": [
    "[-33]% maintenance costs <for [All] units>",
    "Upon capturing a city, receive [10] times its [Culture] production as [Culture] immediately",
    "Only available <before adopting [Order]>",
    "Only available <before adopting [Freedom]>"
   ],
   "ru": "Автократия",
   "branch": "Autocracy",
   "notes": [
    "-33% к стоимости обслуживания · для юнитов: Все",
    "По взятию города, мгновенно получает его производство Культура в виде Культура в 10-кратном размере",
    "Доступно только · до принятия: Порядок",
    "Доступно только · до принятия: Свобода"
   ]
  },
  "Populism": {
   "name": "Populism",
   "uniques": [
    "[+25]% Strength <for [Wounded] units>",
    "[+100]% weight to this choice for AI decisions"
   ],
   "row": 1,
   "column": 2,
   "ru": "Популизм",
   "branch": "Autocracy",
   "era": "Industrial era",
   "notes": [
    "+25% к боевой мощи · для юнитов: Раненые"
   ]
  },
  "Militarism": {
   "name": "Militarism",
   "uniques": [
    "[Gold] cost of purchasing [All] units [-33]%"
   ],
   "row": 1,
   "column": 4,
   "ru": "Милитаризм",
   "branch": "Autocracy",
   "era": "Industrial era",
   "notes": [
    "-33% к стоимости покупки юнитов: Все за Золото"
   ]
  },
  "Fascism": {
   "name": "Fascism",
   "uniques": [
    "[+100]% [Strategic] resource production",
    "[+2] Movement <for [Great General] units>"
   ],
   "requires": [
    "Populism",
    "Militarism"
   ],
   "row": 2,
   "column": 2,
   "ru": "Фашизм",
   "branch": "Autocracy",
   "era": "Industrial era",
   "notes": [
    "+100% к производству ресурса Strategic",
    "+2 к передвижению · для юнитов: Великий полководец"
   ]
  },
  "Police State": {
   "name": "Police State",
   "uniques": [
    "[+3 Happiness] from every [Courthouse]",
    "[+100]% Production when constructing [Courthouse] buildings [in all cities]",
    "[-25]% enemy spy effectiveness [in all cities]"
   ],
   "requires": [
    "Militarism"
   ],
   "row": 2,
   "column": 4,
   "ru": "Полицейское Государство",
   "branch": "Autocracy",
   "era": "Industrial era",
   "notes": [
    "+3 счастья от каждого: Суд",
    "+100% к производству при создании построек: Суд во всех городах",
    "-25% эффективности вражеского шпиона во всех городах"
   ]
  },
  "Total War": {
   "name": "Total War",
   "uniques": [
    "[+25]% Production when constructing [Military] units [in all cities]",
    "New [Military] units start with [15] XP [in all cities]"
   ],
   "requires": [
    "Police State",
    "Fascism"
   ],
   "row": 3,
   "column": 3,
   "ru": "Тотальная Война",
   "branch": "Autocracy",
   "era": "Industrial era",
   "notes": [
    "+25% к производству при создании юнитов: Военный во всех городах",
    "Новые Военный юниты начинают с 15 ОО во всех городах"
   ]
  },
  "Autocracy Complete": {
   "name": "Autocracy Complete",
   "uniques": [
    "[+25]% Strength <when attacking> <for [Military] units> <for [50] turns>",
    "May buy [Great General] units for [1000] [Faith] [in all cities in which the majority religion is a major religion] at an increasing price ([500]) <starting from the [Industrial era]>",
    "Get the leader title of [[leaderName] the Terrible]"
   ],
   "ru": "Автократия Завершена",
   "branch": "Autocracy",
   "era": "Industrial era",
   "notes": [
    "+25% к боевой мощи · когда атакует · для юнитов: Военный · на 50 ходов",
    "Можно покупать юниты: Великий полководец за 1000 Вера во всех городах, в которых большинство исповедует доминирующую религию по возрастающей стоимости (500) · начиная с эпохи: Новейшее время"
   ]
  },
  "Order": {
   "name": "Order",
   "era": "Industrial era",
   "uniques": [
    "[+1 Happiness] [in all cities]",
    "Only available <before adopting [Autocracy]>",
    "Only available <before adopting [Freedom]>"
   ],
   "ru": "Порядок",
   "branch": "Order",
   "notes": [
    "+1 счастья во всех городах",
    "Доступно только · до принятия: Автократия",
    "Доступно только · до принятия: Свобода"
   ]
  },
  "United Front": {
   "name": "United Front",
   "uniques": [
    "Militaristic City-States grant units [2] times as fast when you are at war with a common nation",
    "[-100]% weight to this choice for AI decisions"
   ],
   "row": 1,
   "column": 1,
   "ru": "Объединённый Фронт",
   "branch": "Order",
   "era": "Industrial era",
   "notes": [
    "Воинственные города-государства дарят юниты в 2 раз(а) чаще, когда вы воюете против общего врага"
   ]
  },
  "Planned Economy": {
   "name": "Planned Economy",
   "uniques": [
    "[+25]% [Science] from every [Factory]",
    "[+100]% Production when constructing [Factory] buildings [in all cities]"
   ],
   "row": 1,
   "column": 3,
   "ru": "Плановая Экономика",
   "branch": "Order",
   "era": "Industrial era",
   "notes": [
    "+25% Наука от каждого: Фабрика",
    "+100% к производству при создании построек: Фабрика во всех городах"
   ]
  },
  "Nationalism": {
   "name": "Nationalism",
   "uniques": [
    "[+15]% Strength <for [All] units> <when fighting in [Friendly Land] tiles>"
   ],
   "row": 1,
   "column": 5,
   "ru": "Национализм",
   "branch": "Order",
   "era": "Industrial era",
   "notes": [
    "+15% к боевой мощи · для юнитов: Все · когда сражается на клетках Дружественная территория"
   ]
  },
  "Socialism": {
   "name": "Socialism",
   "requires": [
    "Planned Economy"
   ],
   "uniques": [
    "[-15]% maintenance cost for [all] buildings [in all cities]"
   ],
   "row": 2,
   "column": 3,
   "ru": "Социализм",
   "branch": "Order",
   "era": "Industrial era",
   "notes": [
    "-15% к стоимости обслуживания для все зданий в во всех городах"
   ]
  },
  "Communism": {
   "name": "Communism",
   "requires": [
    "Socialism"
   ],
   "uniques": [
    "[+2 Production] [in all cities]",
    "[+1 Production] from every [Mine]",
    "[+1 Production] from every [Quarry]"
   ],
   "row": 3,
   "column": 3,
   "ru": "Коммунизм",
   "branch": "Order",
   "era": "Industrial era",
   "notes": [
    "+2 производства во всех городах",
    "+1 производства от каждого: Рудник",
    "+1 производства от каждого: Каменоломня"
   ]
  },
  "Order Complete": {
   "name": "Order Complete",
   "uniques": [
    "[+2 Food, +2 Production, +2 Science, +2 Gold, +2 Culture] [in all cities]",
    "May buy [Great Engineer] units for [1000] [Faith] [in all cities in which the majority religion is a major religion] at an increasing price ([500]) <starting from the [Industrial era]>",
    "Get the leader title of [Chairman [leaderName]]"
   ],
   "ru": "Порядок Завершен",
   "branch": "Order",
   "era": "Industrial era",
   "notes": [
    "+2 пищи, +2 производства, +2 науки, +2 золота, +2 культуры во всех городах",
    "Можно покупать юниты: Великий инженер за 1000 Вера во всех городах, в которых большинство исповедует доминирующую религию по возрастающей стоимости (500) · начиная с эпохи: Новейшее время"
   ]
  }
 },
 "eras": {
  "Ancient era": "Древнейший мир",
  "Classical era": "Античность",
  "Medieval era": "Средневековье",
  "Renaissance era": "Новое время",
  "Industrial era": "Новейшее время",
  "Modern era": "Современность",
  "Atomic era": "Атомная эра",
  "Information era": "Информационная эра",
  "Future era": "Будущее"
 },
 "nations": {
  "Spectator": {
   "name": "Spectator",
   "ru": "Зритель"
  },
  "Babylon": {
   "name": "Babylon",
   "uniqueName": "Ingenuity",
   "uniques": [
    "Free [Great Scientist] appears <upon discovering [Writing] technology>",
    "[Great Scientist] is earned [50]% faster"
   ],
   "ru": "Вавилон",
   "notes": [
    "Появляется бесплатный юнит: Великий учёный · при исследовании технологии Письменность ",
    "Великий учёный появляется на 50% быстрее"
   ]
  },
  "Greece": {
   "name": "Greece",
   "uniqueName": "Hellenic League",
   "uniques": [
    "[-50]% City-State Influence degradation",
    "City-State Influence recovers at twice the normal rate",
    "City-State territory always counts as friendly territory"
   ],
   "ru": "Греция",
   "notes": [
    "-50% к снижению влияния на город-государство",
    "Влияние на город-государство восстанавливается вдвое быстрее",
    "Территория города-государства всегда считается дружественной"
   ]
  },
  "China": {
   "name": "China",
   "uniqueName": "Art of War",
   "uniques": [
    "Great General provides double combat bonus",
    "[Great General] is earned [50]% faster",
    "[Great Admiral] is earned [50]% faster"
   ],
   "ru": "Китай",
   "notes": [
    "Великий полководец даёт двойной бонус в бою",
    "Великий полководец появляется на 50% быстрее",
    "Великий адмирал появляется на 50% быстрее"
   ]
  },
  "Egypt": {
   "name": "Egypt",
   "uniqueName": "Monument Builders",
   "uniques": [
    "[+20]% Production when constructing [All] wonders [in all cities]"
   ],
   "ru": "Египет",
   "notes": [
    "+20% к производству при создании чудес: Все во всех городах"
   ]
  },
  "England": {
   "name": "England",
   "uniqueName": "Sun Never Sets",
   "uniques": [
    "[+2] Movement <for [Water] units>",
    "Gain an extra spy <upon entering the [Renaissance era]>"
   ],
   "ru": "Англия",
   "notes": [
    "+2 к передвижению · для юнитов: Морские",
    "Получите дополнительного шпиона · при вхождении в эпоху Новое время"
   ]
  },
  "France": {
   "name": "France",
   "uniqueName": "Ancien Régime",
   "uniques": [
    "[+2 Culture] [in all cities] <before discovering [Steam Power]>"
   ],
   "ru": "Франция",
   "notes": [
    "+2 культуры во всех городах · до исследования: Паровой двигатель"
   ]
  },
  "Russia": {
   "name": "Russia",
   "uniqueName": "Siberian Riches",
   "uniques": [
    "[+1 Production] from every [Strategic resource]",
    "[+100]% [Horses] resource production",
    "[+100]% [Iron] resource production",
    "[+100]% [Uranium] resource production"
   ],
   "ru": "Россия",
   "notes": [
    "+1 производства от каждого: Стратегический ресурс",
    "+100% к производству ресурса Лошади",
    "+100% к производству ресурса Железо",
    "+100% к производству ресурса Уран"
   ]
  },
  "Rome": {
   "name": "Rome",
   "uniqueName": "The Glory of Rome",
   "uniques": [
    "[+25]% Production towards any buildings that already exist in the Capital"
   ],
   "ru": "Рим",
   "notes": [
    "+25% к производству при строительстве любых зданий, которые существуют в столице"
   ]
  },
  "Arabia": {
   "name": "Arabia",
   "uniqueName": "Trade Caravans",
   "uniques": [
    "[+1 Gold] from each Trade Route",
    "[+100]% [Oil] resource production"
   ],
   "ru": "Аравия",
   "notes": [
    "+1 золота от каждого торгового маршрута",
    "+100% к производству ресурса Нефть"
   ]
  },
  "America": {
   "name": "America",
   "uniqueName": "Manifest Destiny",
   "uniques": [
    "[+1] Sight <for [{Military} {Land}] units>",
    "[-50]% Gold cost of acquiring tiles [in all cities]"
   ],
   "ru": "Америка",
   "notes": [
    "+1 к радиусу обзора · для юнитов: {Military} {Land}",
    "-50% к затратам золота на приобретение клеток во всех городах"
   ]
  },
  "Japan": {
   "name": "Japan",
   "uniqueName": "Bushido",
   "uniques": [
    "No damage penalty for wounded units <for [non-[Air]] units>"
   ],
   "ru": "Япония",
   "notes": [
    "Нет штрафа к наносимому урону для раненых юнитов · для юнитов: non-[Air]"
   ]
  },
  "India": {
   "name": "India",
   "uniqueName": "Population Growth",
   "uniques": [
    "[+100]% unhappiness from the number of cities",
    "[-50]% Unhappiness from [Population] [in all cities]"
   ],
   "ru": "Индия",
   "notes": [
    "+100% недовольство от числа городов",
    "-50% к недовольству от Население во всех городах"
   ]
  },
  "Germany": {
   "name": "Germany",
   "uniqueName": "Furor Teutonicus",
   "uniques": [
    "When conquering an encampment, earn [25] Gold and recruit a Barbarian unit <with [67]% chance>",
    "[-25]% maintenance costs <for [Land] units>"
   ],
   "ru": "Германия",
   "notes": [
    "При захвате лагеря получает 25 золота и переманивает варварского юнита к себе · с 67% шансом",
    "-25% к стоимости обслуживания · для юнитов: Наземные"
   ]
  },
  "The Ottomans": {
   "name": "The Ottomans",
   "uniqueName": "Barbary Corsairs",
   "uniques": [
    "[-66]% maintenance costs <for [Water] units>",
    "When defeating a [{Barbarian} {Water}] unit, earn [25] Gold and recruit it <with [50]% chance>"
   ],
   "ru": "Турция",
   "notes": [
    "-66% к стоимости обслуживания · для юнитов: Морские",
    "При разгроме юнита: {Barbarian} {Water} получает 25 золота и переманивает его к себе · с 50% шансом"
   ]
  },
  "Korea": {
   "name": "Korea",
   "uniqueName": "Scholars of the Jade Hall",
   "uniques": [
    "[+2 Science] from every specialist [in all cities]",
    "[+2 Science] from every [Great Improvement]",
    "Receive a tech boost when scientific buildings/wonders are built in capital"
   ],
   "ru": "Корея",
   "notes": [
    "+2 науки от каждого специалиста во всех городах",
    "+2 науки от каждого: Великое улучшение",
    "Получайте бонус к технологиям при постройке определенных научных зданий/чудес в столице"
   ]
  },
  "Iroquois": {
   "name": "Iroquois",
   "uniqueName": "The Great Warpath",
   "uniques": [
    "All units move through Forest and Jungle Tiles in friendly territory as if they have roads. These tiles can be used to establish City Connections upon researching the Wheel."
   ],
   "ru": "Ирокезы",
   "notes": [
    "Все юниты двигаются по джунглям и лесам дружественной территории так, будто на них есть дороги. После исследования Колеса такие клетки соединяют города."
   ]
  },
  "Persia": {
   "name": "Persia",
   "uniqueName": "Achaemenid Legacy",
   "uniques": [
    "[+50]% Golden Age length",
    "[+1] Movement <for [All] units> <during a Golden Age>",
    "[+10]% Strength <for [All] units> <during a Golden Age>"
   ],
   "ru": "Персия",
   "notes": [
    "+50% к продолжительности золотого века",
    "+1 к передвижению · для юнитов: Все · во время золотого века",
    "+10% к боевой мощи · для юнитов: Все · во время золотого века"
   ]
  },
  "Polynesia": {
   "name": "Polynesia",
   "uniqueName": "Wayfinding",
   "uniques": [
    "Enables embarkation for land units <starting from the [Ancient era]> <Suppress warning [*contains a conditional on a unit movement unique*]>",
    "Enables [All] units to enter ocean tiles <starting from the [Ancient era]>",
    "[+1] Sight <for [Embarked] units>",
    "[+10]% Strength <within [2] tiles of a [Moai]>"
   ],
   "ru": "Полинезия",
   "notes": [
    "Позволяет юнитам: Все выходить в океан · начиная с эпохи: Древнейший мир",
    "+1 к радиусу обзора · для юнитов: Погруженные",
    "+10% к боевой мощи · в радиусе 2 клеток от: Статуя Моаи"
   ]
  },
  "Siam": {
   "name": "Siam",
   "uniqueName": "Father Governs Children",
   "uniques": [
    "[+50]% [Food] from City-States",
    "[+50]% [Culture] from City-States",
    "[+50]% [Faith] from City-States",
    "Military Units gifted from City-States start with [+10] XP"
   ],
   "ru": "Сиам",
   "notes": [
    "+50% Еда от городов-государств",
    "+50% Культура от городов-государств",
    "+50% Вера от городов-государств",
    "Военные юниты, подаренные городами-государствами, начинают с +10 ОО"
   ]
  },
  "Spain": {
   "name": "Spain",
   "uniqueName": "Seven Cities of Gold",
   "uniques": [
    "[+100 Gold] for discovering a Natural Wonder (bonus enhanced to [+500 Gold] if first to discover it)",
    "[+1 Happiness] for every known Natural Wonder",
    "[+100]% Yield from every [Natural Wonder]"
   ],
   "ru": "Испания",
   "notes": [
    "+100 золота за открытие чуда природы (бонус увеличивается до +500 золота, если он обнаружен первым)",
    "+1 счастья за каждое известное чудо природы",
    "+100% к доходу от каждого: Чудо природы"
   ]
  },
  "Songhai": {
   "name": "Songhai",
   "uniqueName": "River Warlord",
   "uniques": [
    "Receive [+200]% Gold from Barbarian encampments and pillaging Cities",
    "[+100]% Strength <when defending> <for [Embarked] units>",
    "[{Military} {Land}] units gain the [Amphibious] promotion"
   ],
   "ru": "Сонгай",
   "notes": [
    "Получать +200% золота от лагерей варваров и разграбления городов",
    "+100% к боевой мощи · когда защищается · для юнитов: Погруженные",
    "{Military} {Land} юниты получают повышение Морской десант"
   ]
  },
  "Mongolia": {
   "name": "Mongolia",
   "uniqueName": "Mongol Terror",
   "uniques": [
    "[+30]% Strength <vs [City-States]>",
    "[+1] Movement <for [Mounted] units>"
   ],
   "ru": "Монголия",
   "notes": [
    "+30% к боевой мощи · против Города-государства",
    "+1 к передвижению · для юнитов: Конница"
   ]
  },
  "Aztecs": {
   "name": "Aztecs",
   "uniqueName": "Sacrificial Captives",
   "uniques": [
    "Earn [100]% of killed [Military] unit's [Strength] as [Culture]"
   ],
   "ru": "Ацтеки",
   "notes": [
    "Получает 100% Мощь уничтоженного Военный юнита в виде Культура"
   ]
  },
  "Inca": {
   "name": "Inca",
   "uniqueName": "Great Andean Road",
   "uniques": [
    "Units ignore terrain costs when moving into any tile with Hills",
    "[-50]% maintenance on road & railroads",
    "No Maintenance costs for improvements in [Hill] tiles"
   ],
   "ru": "Инки",
   "notes": [
    "Юниты игнорируют штрафы ОП за местность с холмами",
    "-50% к стоимости обслуживания дорог и железных дорог",
    "Улучшения на клетках Холм содержатся бесплатно"
   ]
  },
  "Denmark": {
   "name": "Denmark",
   "uniqueName": "Viking Fury",
   "uniques": [
    "[+1] Movement <for [Embarked] units>",
    "[1] Movement point cost to disembark <for [All] units>",
    "No movement cost to pillage <for [Melee] units>"
   ],
   "ru": "Дания",
   "notes": [
    "+1 к передвижению · для юнитов: Погруженные",
    "1 очков передвижения, чтобы высадиться на берег · для юнитов: Все",
    "Не тратит ОП на грабёж · для юнитов: Ближнебойный"
   ]
  },
  "The Huns": {
   "name": "The Huns",
   "uniqueName": "Scourge of God",
   "uniques": [
    "[+1 Production] from every [Pasture]",
    "Cities are razed [2] times as fast",
    "Starts with [Animal Husbandry]",
    "\"Borrows\" city names from other civilizations in the game"
   ],
   "ru": "Гунны",
   "notes": [
    "+1 производства от каждого: Выгон",
    "Города разрушаются в 2 раз(а) быстрее",
    "Начинает с технологией Животноводство",
    "\"Одалживает\" названия городов у других цивилизаций в игре"
   ]
  },
  "The Netherlands": {
   "name": "The Netherlands",
   "uniqueName": "Dutch East India Company",
   "uniques": [
    "Retain [50]% of the happiness from a luxury after the last copy has been traded away"
   ],
   "ru": "Нидерланды",
   "notes": [
    "50% счастья от редкого ресурса сохраняется при продаже последней его единицы"
   ]
  },
  "Sweden": {
   "name": "Sweden",
   "uniqueName": "Nobel Prize",
   "uniques": [
    "Gain [90] Influence with a [Great Person] gift to a City-State",
    "When declaring friendship, both parties gain a [10]% boost to great person generation"
   ],
   "ru": "Швеция",
   "notes": [
    "При дарении Великий человек городу-государству влияние на него увеличивается на 90",
    "При объявлении дружбы обе стороны получают 10% бонус к появлению Великих людей"
   ]
  },
  "Austria": {
   "name": "Austria",
   "uniqueName": "Diplomatic Marriage",
   "uniques": [
    "Can spend Gold to annex or puppet a City-State that has been your Ally for [5] turns"
   ],
   "ru": "Австрия",
   "notes": [
    "Может тратить золото чтобы аннексировать или сделать сателлитом город-государство который был вашим союзником на протяжении 5 ходов"
   ]
  },
  "Carthage": {
   "name": "Carthage",
   "uniqueName": "Phoenician Heritage",
   "uniques": [
    "Gain a free [Harbor] [in all coastal cities]",
    "Land units may cross [Mountain] tiles after the first [Great General] is earned",
    "Comment [Units ending their turn on [Mountain] tiles take [50] damage]"
   ],
   "ru": "Карфаген",
   "notes": [
    "Появляется бесплатная постройка Гавань во всех прибрежных городах",
    "Сухопутные юниты могут пересекать клетки Гора после того, как появился первый Великий полководец"
   ]
  },
  "Byzantium": {
   "name": "Byzantium",
   "uniqueName": "Patriarchate of Constantinople",
   "uniques": [
    "May choose [1] additional belief(s) of any type when [founding] a religion"
   ],
   "ru": "Византия",
   "notes": [
    "Можно дополнительно выбрать 1 верований, когда основывается религия"
   ]
  },
  "Celts": {
   "name": "Celts",
   "uniqueName": "Druidic Lore",
   "uniques": [
    "[+1 Faith] [in all cities] <with [1] to [2] neighboring [{unimproved} {Forest}] tiles>",
    "[+2 Faith] [in all cities] <with [3] to [6] neighboring [{unimproved} {Forest}] tiles>"
   ],
   "ru": "Кельты",
   "notes": [
    "+1 веры во всех городах · когда от 2 до 1 соседних клеток {unimproved} {Forest}",
    "+2 веры во всех городах · когда от 6 до 3 соседних клеток {unimproved} {Forest}"
   ]
  },
  "Ethiopia": {
   "name": "Ethiopia",
   "uniqueName": "Spirit of Adwa",
   "uniques": [
    "[+20]% Strength <when fighting units from a Civilization with more Cities than you>"
   ],
   "ru": "Эфиопия",
   "notes": [
    "+20% к боевой мощи · когда сражается с юнитами из цивилизации с большим числом городов чем у вас"
   ]
  },
  "The Maya": {
   "name": "The Maya",
   "uniqueName": "The Long Count",
   "uniques": [
    "Receive a free Great Person at the end of every [Maya Long Count calendar cycle] (every 394 years), after researching [Theology]. Each bonus person can only be chosen once.",
    "Once The Long Count activates, the year on the world screen displays as the traditional Mayan Long Count."
   ],
   "ru": "Майя",
   "notes": [
    "Получает бесплатного Великого человека в конце каждого Календарный цикл Длинного счета майя (раз в 394 года) после исследования Богословие. Каждого Великого человека можно выбрать только один раз.",
    "С момента действия длинного счета год на экране отображается традиционным длинным счетом майя"
   ]
  },
  "Brussels": {
   "name": "Brussels",
   "cityStateType": "Cultured",
   "ru": "Брюссель"
  },
  "Bucharest": {
   "name": "Bucharest",
   "cityStateType": "Cultured",
   "ru": "Бухарест"
  },
  "Florence": {
   "name": "Florence",
   "cityStateType": "Cultured",
   "ru": "Флоренция"
  },
  "Kabul": {
   "name": "Kabul",
   "cityStateType": "Cultured",
   "ru": "Кабул"
  },
  "Kathmandu": {
   "name": "Kathmandu",
   "cityStateType": "Cultured",
   "ru": "Катманду"
  },
  "Kuala Lumpur": {
   "name": "Kuala Lumpur",
   "cityStateType": "Cultured",
   "ru": "Куала-Лумпур"
  },
  "Milan": {
   "name": "Milan",
   "cityStateType": "Cultured",
   "ru": "Милан"
  },
  "Monaco": {
   "name": "Monaco",
   "cityStateType": "Cultured",
   "ru": "Монако"
  },
  "Prague": {
   "name": "Prague",
   "cityStateType": "Cultured",
   "ru": "Прага"
  },
  "Yerevan": {
   "name": "Yerevan",
   "cityStateType": "Cultured",
   "ru": "Ереван"
  },
  "Cape Town": {
   "name": "Cape Town",
   "cityStateType": "Maritime",
   "ru": "Кейптаун"
  },
  "Helsinki": {
   "name": "Helsinki",
   "uniques": [
    "Will not be displayed in Civilopedia",
    "Will not be chosen for new games",
    "Excluded from map editor"
   ],
   "cityStateType": "Maritime",
   "ru": "Хельсинки",
   "notes": [
    "Не будет выбрано для новых игр"
   ]
  },
  "Manila": {
   "name": "Manila",
   "cityStateType": "Maritime",
   "ru": "Манила"
  },
  "Mogadishu": {
   "name": "Mogadishu",
   "uniques": [
    "Will not be displayed in Civilopedia",
    "Will not be chosen for new games",
    "Excluded from map editor"
   ],
   "cityStateType": "Maritime",
   "ru": "Могадишо",
   "notes": [
    "Не будет выбрано для новых игр"
   ]
  },
  "Mombasa": {
   "name": "Mombasa",
   "cityStateType": "Maritime",
   "ru": "Момбаса"
  },
  "Quebec City": {
   "name": "Quebec City",
   "cityStateType": "Maritime",
   "ru": "Квебек"
  },
  "Ragusa": {
   "name": "Ragusa",
   "cityStateType": "Maritime",
   "ru": "Рагуза"
  },
  "Rio de Janeiro": {
   "name": "Rio de Janeiro",
   "cityStateType": "Maritime",
   "ru": "Рио-де-Жанейро"
  },
  "Sydney": {
   "name": "Sydney",
   "cityStateType": "Maritime",
   "ru": "Сидней"
  },
  "Ur": {
   "name": "Ur",
   "uniques": [
    "Will not be displayed in Civilopedia",
    "Will not be chosen for new games",
    "Excluded from map editor"
   ],
   "cityStateType": "Maritime",
   "ru": "Ур",
   "notes": [
    "Не будет выбрано для новых игр"
   ]
  },
  "Vancouver": {
   "name": "Vancouver",
   "uniques": [
    "Will not be displayed in Civilopedia",
    "Will not be chosen for new games",
    "Excluded from map editor"
   ],
   "cityStateType": "Maritime",
   "ru": "Ванкувер",
   "notes": [
    "Не будет выбрано для новых игр"
   ]
  },
  "Venice": {
   "name": "Venice",
   "cityStateType": "Maritime",
   "ru": "Венеция"
  },
  "Antwerp": {
   "name": "Antwerp",
   "cityStateType": "Mercantile",
   "ru": "Антверпен"
  },
  "Cahokia": {
   "name": "Cahokia",
   "cityStateType": "Mercantile",
   "ru": "Кахокия"
  },
  "Colombo": {
   "name": "Colombo",
   "cityStateType": "Mercantile",
   "ru": "Коломбо"
  },
  "Genoa": {
   "name": "Genoa",
   "cityStateType": "Mercantile",
   "ru": "Генуя"
  },
  "Hong Kong": {
   "name": "Hong Kong",
   "cityStateType": "Mercantile",
   "ru": "Гонг Конг"
  },
  "Singapore": {
   "name": "Singapore",
   "cityStateType": "Mercantile",
   "ru": "Сингапур"
  },
  "Tyre": {
   "name": "Tyre",
   "cityStateType": "Mercantile",
   "ru": "Тир"
  },
  "Zanzibar": {
   "name": "Zanzibar",
   "cityStateType": "Mercantile",
   "ru": "Занзибар"
  },
  "Zurich": {
   "name": "Zurich",
   "cityStateType": "Mercantile",
   "ru": "Зурих"
  },
  "Almaty": {
   "name": "Almaty",
   "cityStateType": "Militaristic",
   "ru": "Алматы"
  },
  "Belgrade": {
   "name": "Belgrade",
   "cityStateType": "Militaristic",
   "ru": "Белград"
  },
  "Budapest": {
   "name": "Budapest",
   "cityStateType": "Militaristic",
   "ru": "Будапешт"
  },
  "Dublin": {
   "name": "Dublin",
   "uniques": [
    "Will not be displayed in Civilopedia",
    "Will not be chosen for new games",
    "Excluded from map editor"
   ],
   "cityStateType": "Militaristic",
   "ru": "Дублин",
   "notes": [
    "Не будет выбрано для новых игр"
   ]
  },
  "Edinburgh": {
   "name": "Edinburgh",
   "uniques": [
    "Will not be displayed in Civilopedia",
    "Will not be chosen for new games",
    "Excluded from map editor"
   ],
   "cityStateType": "Militaristic",
   "ru": "Эдинбург",
   "notes": [
    "Не будет выбрано для новых игр"
   ]
  },
  "Hanoi": {
   "name": "Hanoi",
   "cityStateType": "Militaristic",
   "ru": "Ханой"
  },
  "M'Banza-Kongo": {
   "name": "M'Banza-Kongo",
   "uniques": [
    "Will not be displayed in Civilopedia",
    "Will not be chosen for new games",
    "Excluded from map editor"
   ],
   "cityStateType": "Militaristic",
   "ru": "Мбанза-Конго",
   "notes": [
    "Не будет выбрано для новых игр"
   ]
  },
  "Sidon": {
   "name": "Sidon",
   "cityStateType": "Militaristic",
   "ru": "Сидон"
  },
  "Valletta": {
   "name": "Valletta",
   "cityStateType": "Militaristic",
   "ru": "Валлетта"
  },
  "Bratislava": {
   "name": "Bratislava",
   "cityStateType": "Religious",
   "ru": "Братислава"
  },
  "Geneva": {
   "name": "Geneva",
   "cityStateType": "Religious",
   "ru": "Женева"
  },
  "Jerusalem": {
   "name": "Jerusalem",
   "cityStateType": "Religious",
   "ru": "Иерусалим"
  },
  "La Venta": {
   "name": "La Venta",
   "cityStateType": "Religious",
   "ru": "Ла-Вента"
  },
  "Lhasa": {
   "name": "Lhasa",
   "cityStateType": "Religious",
   "ru": "Лхаса"
  },
  "Vatican City": {
   "name": "Vatican City",
   "cityStateType": "Religious",
   "ru": "Ватикан"
  },
  "Wittenberg": {
   "name": "Wittenberg",
   "cityStateType": "Religious",
   "ru": "Виттенбург"
  },
  "Barbarians": {
   "name": "Barbarians",
   "uniques": [
    "Can only heal by pillaging",
    "Excluded from map editor",
    "[Water] units gain the [Unable to pillage tiles] promotion"
   ],
   "ru": "Варвары",
   "notes": [
    "Может излечиваться только путем разграблений",
    "Морские юниты получают повышение Не может разграблять клетки"
   ]
  }
 }
};

// Asgard seasonal trading unit.
rules.units.Caravan = {
  name: 'Caravan',
  ru: 'Караван',
  unitType: 'Civilian',
  movement: 2,
  requiredTech: 'The Wheel',
  cost: 50,
  notes: ['Перевозит пищу и ресурсы. В пути может идти с военной охраной.']
};
