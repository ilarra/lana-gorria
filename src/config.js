// Where the league lives on gieskubaloia.eus. For a new season or phase, open the
// group on the federation site and copy these ids from the address bar.
export const config = {
  season: 29, // 2026/2027
  reference: 234, // Infantiles y alevines 2026-27
  category: 326, // Infantil femenino - Liga A
  team: 'LANA GORRIA ALOÑA MENDI K.E.',
  currentGroup: 3,
  groups: {
    1: { name: 'Grupo A', phase: 1 },
    2: { name: 'Grupo B', phase: 1 },
    3: { name: 'Grupo Z', phase: 2 },
    4: { name: 'Second-phase lower group', phase: 2 },
  },
};

const shortNames = {
  'LANA GORRIA ALOÑA MENDI K.E.': 'Lana Gorria',
  'HERNANI AKOLA E.T.': 'Hernani',
  'BQD BIDAIAK PULPO EK': 'Pulpo BQD',
  'GALDONA BURDINDEGIA PULPO EK': 'Pulpo Galdona',
  'BOGA BOGA SINERGIA ORIO ERAGIN': 'Orio',
  'ASTIGARRAGAKO MUNDARRO KE': 'Mundarro',
  'ASTIGARRAGA GYS SPORT ELGOIBAR': 'Elgoibar',
  'EIBAR ESKUBALOIA A': 'Eibar A',
  'LEIZARAN MC DONALDS ANDOAIN': 'Leizaran',
  'LARRAIOZ ZKE': 'Larraioz ZKE',
  'EREINTZA AGUAPLAST': 'Ereintza Aguaplast',
  'EREINTZA EXPOCASION': 'Ereintza Expocasion',
  'MBE TRANS EUSKADI GROUP ZKE': 'MBE Trans ZKE',
  'SAIEKO OLATZ IBARRA ILEAPAINDEGIA': 'Saieko',
  'BERA BERA': 'Bera Bera',
  'UROLA E.K. UGLE': 'Urola',
  'TIK AKADEMIA LEGAZPI': 'Legazpi',
  'EGIA URDINA': 'Egia Urdina',
  'BONSAY ZKE': 'Bonsay ZKE',
  'AIALA ZKE': 'Aiala ZKE',
};

export const shortName = (name) => shortNames[name] ?? name;
