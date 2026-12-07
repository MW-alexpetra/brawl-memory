
function createBrawlers(rarity, entries) {
    return entries.map(([id, name, unlockStep]) => ({
        id: id,
        name: name,
        image: "./img/" + id + ".png",
        rarity: rarity,
        unlockStep: unlockStep
    }));
}

export const brawlers = [

    // BRAWLER INIZIALE
    ...createBrawlers("starter", [
        ["shelly", "Shelly", 1]
    ]),

    // BRAWLER RARI
    ...createBrawlers("rare", [
        ["colt", "Colt", 1],
        ["bull", "Bull", 1],
        ["brock", "Brock", 1],
        ["barley", "Barley", 2],
        ["nita", "Nita", 2],
        ["el_primo", "El Primo", 3],
        ["poco", "Poco", 3],
        ["rosa", "Rosa", 3]
    ]),

    // BRAWLER SUPER RARI
    ...createBrawlers("super_rare", [
        ["rico", "Rico", 4],
        ["jessie", "Jessie", 4],
        ["dynamike", "Dynamike", 4],
        ["darryl", "Darryl", 5],
        ["penny", "Penny", 5],
        ["tick", "Tick", 5],
        ["carl", "Carl", 6],
        ["8_bit", "8-Bit", 6],
        ["jacky", "Jacky", 6],
        ["gus", "Gus", 6]
    ]),

    // BRAWLER EPICI
    ...createBrawlers("epic", [
        ["bo", "Bo", 7],
        ["piper", "Piper", 7],
        ["pam", "Pam", 7],
        ["frank", "Frank", 7],
        ["bibi", "Bibi", 7],

        ["bea", "Bea", 8],
        ["emz", "Emz", 8],
        ["gale", "Gale", 8],
        ["nani", "Nani", 8],
        ["colette", "Colette", 8],

        ["edgar", "Edgar", 9],
        ["stu", "Stu", 9],
        ["belle", "Belle", 9],
        ["grom", "Grom", 9],
        ["griff", "Griff", 9],

        ["ash", "Ash", 10],
        ["lola", "Lola", 10],
        ["bonnie", "Bonnie", 10],
        ["sam", "Sam", 10],
        ["mandy", "Mandy", 10],

        ["maisie", "Maisie", 11],
        ["hank", "Hank", 11],
        ["pearl", "Pearl", 11],
        ["larry_lawrie", "Larry & Lawrie", 11],
        ["angelo", "Angelo", 11],

        ["berry", "Berry", 12],
        ["shade", "Shade", 12],
        ["meeple", "Meeple", 12],
        ["trunk", "Trunk", 12],
        ["bolt", "Bolt", 12]
    ]),

    // BRAWLER MITICI
    ...createBrawlers("mythic", [
        ["mortis", "Mortis", 13],
        ["tara", "Tara", 13],
        ["gene", "Gene", 13],
        ["mr_p", "Mr. P", 13],
        ["max", "Max", 13],
        ["sprout", "Sprout", 13],
        ["lou", "Lou", 13],

        ["byron", "Byron", 14],
        ["ruffs", "Ruffs", 14],
        ["squeak", "Squeak", 14],
        ["buzz", "Buzz", 14],
        ["fang", "Fang", 14],
        ["eve", "Eve", 14],
        ["janet", "Janet", 14],
        ["otis", "Otis", 14],

        ["buster", "Buster", 15],
        ["gray", "Gray", 15],
        ["rt", "R-T", 15],
        ["willow", "Willow", 15],
        ["doug", "Doug", 15],
        ["chuck", "Chuck", 15],
        ["charlie", "Charlie", 15],

        ["mico", "Mico", 16],
        ["melodie", "Melodie", 16],
        ["lily", "Lily", 16],
        ["clancy", "Clancy", 16],
        ["moe", "Moe", 16],
        ["juju", "Juju", 16],
        ["ollie", "Ollie", 16],
        ["lumi", "Lumi", 16],

        ["finx", "Finx", 17],
        ["jae_yong", "Jae-Yong", 17],
        ["alli", "Alli", 17],
        ["mina", "Mina", 17],
        ["ziggy", "Ziggy", 17],
        ["gigi", "Gigi", 17],
        ["glowy", "Glowy", 17],

        ["najia", "Najia", 18],
        ["damian", "Damian", 18],
        ["starr_nova", "Starr Nova", 18],
        ["wendy", "Wendy", 18],
        ["cosmo", "Cosmo", 18],
        ["vince", "Vince", 18],
        ["rey", "Rey", 18],
        ["ruby", "Ruby", 18]
    ]),

    // BRAWLER LEGGENDARI
    ...createBrawlers("legendary", [
        ["spike", "Spike", 19],
        ["crow", "Crow", 19],
        ["leon", "Leon", 19],
        ["sandy", "Sandy", 19],
        ["surge", "Surge", 19],

        ["amber", "Amber", 20],
        ["meg", "Meg", 20],
        ["chester", "Chester", 20],
        ["cordelius", "Cordelius", 20],
        ["kit", "Kit", 20],

        ["draco", "Draco", 21],
        ["kenji", "Kenji", 21],
        ["pierce", "Pierce", 21],
        ["nori", "Nori", 21],
        ["thunder_frogs", "Thunder Frogs", 21]
    ]),

    // BRAWLER ULTRA LEGGENDARI
    ...createBrawlers("ultra_legendary", [
        ["kaze", "Kaze", 22],
        ["sirius", "Sirius", 22]
    ])

];
