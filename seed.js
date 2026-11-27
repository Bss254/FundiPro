// Reference data (NOT user data). Used as a fallback until Supabase is configured,
// and as the source for the SQL seed in Stage 2. No fundi records live here.

export const CATEGORIES = [
  ['plumbing', 'Plumbing', '🚰'],
  ['electrical', 'Electrical installation and repair', '💡'],
  ['carpentry', 'Carpentry and furniture', '🪚'],
  ['masonry', 'Masonry and construction', '🧱'],
  ['painting', 'Painting and decoration', '🎨'],
  ['welding', 'Welding and metal fabrication', '🔥'],
  ['mechanics', 'Mechanics and automotive repair', '🔧'],
  ['cleaning', 'Cleaning services', '🧹'],
  ['electronics-repair', 'Electronics repair', '📺'],
  ['appliance-repair', 'Appliance repair', '🧺'],
  ['roofing', 'Roofing', '🏠'],
  ['tiling', 'Tiling', '◻️'],
  ['gypsum', 'Gypsum installation', '🏛️'],
  ['landscaping', 'Landscaping and gardening', '🌿'],
  ['pest-control', 'Pest control', '🐜'],
  ['beauty-barber', 'Beauty and barber services', '✂️'],
  ['tailoring', 'Tailoring and fashion', '🧵'],
  ['cctv-security', 'CCTV and security installation', '📹'],
  ['solar', 'Solar installation', '☀️'],
  ['computer-it', 'Computer and IT services', '💻'],
  ['phone-repair', 'Phone repair', '📱'],
  ['moving-transport', 'Moving and transport', '🚚'],
  ['plumbing-maintenance', 'Plumbing maintenance', '🛠️'],
  ['other', 'Other services', '➕'],
].map(([slug, name, icon], i) => ({ id: slug, slug, name, icon, sort_order: i }));

// Photo slots, in the order the photos were supplied.
export const IMAGES = {
  electrical: 'images/1-electrical-lines.jpg',
  plumbing: 'images/plumber-wrenches.jpg',
  'cctv-security': 'images/cctv-install.jpg',
  masonry: 'images/4-masonry.jpg',
  welding: 'images/welder.jpg',
  mechanics: 'images/6-mechanic.jpg',
  whyChoose: 'images/water-works-crew.jpg',
  joinCta: 'images/fundi-icon.jpg',
};

export const POPULAR_SLUGS = ['electrical', 'plumbing', 'cctv-security', 'masonry', 'welding', 'mechanics'];

export const COUNTIES = [
  {
    slug: 'kakamega', name: 'Kakamega',
    towns: ['Kakamega Town', 'Mumias', 'Butere', 'Malava', 'Lugari (Lumakanda)', 'Shinyalu', 'Ikolomani (Khayega)', 'Khwisero', 'Navakholo', 'Matungu', 'Likuyani (Sango)'],
  },
  {
    slug: 'bungoma', name: 'Bungoma',
    towns: ['Bungoma Town', 'Webuye', 'Kimilili', 'Chwele', 'Malakisi', 'Sirisia', 'Kapsokwony', 'Bumula', 'Tongaren', 'Naitiri', 'Kanduyi'],
  },
  {
    slug: 'trans-nzoia', name: 'Trans-Nzoia',
    towns: ['Kitale', 'Kiminini', 'Endebess', 'Saboti', 'Kwanza', 'Cherangany', 'Maili Saba', 'Kachibora'],
  },
];

// Areas (estates and wards) offered as suggestions once a town is chosen. The database list (Admin > Locations) takes over when connected.
export const AREAS = {
  Kitale: ['Kitale Town Centre', 'Milimani', 'Kibomet', 'Kipsongo', 'Tuwan', 'Matisi', 'Sirende', 'Waitaluk', 'Bidii', 'Hospital', 'Kinyoro', 'Kapomboi'],
};

// Wide banner photos for service pages (falls back to the plain blue header when a service has none).
export const BANNERS = {
  electrical: 'images/7-electrical-install.jpg',
  plumbing: 'images/2-plumbing.jpg',
  'cctv-security': 'images/3-network-cctv.jpg',
  masonry: 'images/4-masonry.jpg',
  welding: 'images/welder.jpg',
  mechanics: 'images/6-mechanic.jpg',
};
export const COUNTY_BANNERS = { kakamega: 'images/kakamega-aerial.jpg' };

export const BLURBS = {
  electrical: 'Wiring, sockets, lighting, distribution boards, fault finding and safe repairs for homes and businesses.',
  plumbing: 'Leaking taps and pipes, bathroom and kitchen fittings, water tanks, pumps and drainage.',
  'cctv-security': 'CCTV cameras, alarms, electric fences, access control and network cabling.',
  masonry: 'Walling, plastering, floors, foundations, tiling and general building work.',
  welding: 'Gates, window grills, doors, roof trusses, tanks stands and custom metal work.',
  mechanics: 'Servicing, diagnostics and repairs for cars, motorbikes and light vehicles.',
};
