/**
 * Čistý modul pre „Štúdio kariet a promptov“ (admin/dev obrazovka) — 58-kartový systém.
 * Bez priamej závislosti na `virtual:cards-manifest`, aby bol 100 % testovateľný aj v Node unit testoch.
 *
 * Zlučuje:
 * - 18 bronzových kariet strojov (`MACHINE_CARDS` v `src/cards.js`),
 * - 40 zamykacích kariet čiat (25 strieborných + 15 zlatých `CREW_CARDS` v `src/cards.js`),
 * - 5 trofejných pečatí (`TROPHY_CARDS` v `src/cards.js`),
 * - 9 stavieb (`BUILDINGS` v `src/buildings.js`),
 * - živý manifest súborov z `public/cards/` (`virtual:cards-manifest`),
 * - vlastné návrhy a úpravy promptov z `localStorage` (`garaz_cards_studio_v1`).
 */

import { CARD_FRAME_BY_RARITY, MEDALLION_RING_PATH } from '../cards.js';

export const CARDS_STUDIO_STORAGE_KEY = 'garaz_cards_studio_v1';

export const CARDS_STUDIO_FOLDERS = Object.freeze([
  'art',
  'trophies',
  'buildings',
  'frames',
  'medallions',
]);

export const WATERCOLOR_STYLE_ANCHOR =
  "Warm European children's storybook watercolor illustration with crisp delicate sepia ink outlines, soft morning sunlight, gentle pastel sky, hand-painted gouache highlights, rich natural textures, clean 2:3 vertical composition with generous breathing room at top and bottom for card frame overlay, NO text, NO letters, NO border, NO UI frame, NO watermark.";

export const ANTIGRAVITY_ACTION_TYPES = Object.freeze([
  Object.freeze({
    id: 'add_drafts_to_code',
    label: 'Pridať nové návrhy kariet do src/cards.js',
    description: 'Vygeneruje prompt na dopísanie označených návrhov vrátane slotov, vzácnosti a unit testov.',
  }),
  Object.freeze({
    id: 'audit_missing_assets',
    label: 'Skontrolovať chýbajúce podklady a nepoužité súbory',
    description: 'Zhrnie chýbajúce .webp obrázky, chýbajúce medailóny aj nepoužité súbory v public/cards/.',
  }),
  Object.freeze({
    id: 'prepare_phase_2b',
    label: 'Pripraviť Fázu 2B (Trofeje a Stavenisko v UI)',
    description: 'Vygeneruje technické zadanie pre implementáciu zobrazenia trofejných pečatí a stavieb.',
  }),
  Object.freeze({
    id: 'update_existing_cards',
    label: 'Upraviť definície vybraných kariet v kóde',
    description: 'Prompt na zosúladenie vybraných kariet/stavieb s novou grafikou alebo kategóriami.',
  }),
]);

function makePreset(shortScene, englishScene) {
  return Object.freeze({
    shortScene,
    fullPrompt: `${englishScene} ${WATERCOLOR_STYLE_ANCHOR}`,
  });
}

/**
 * Predvolené krátke scény (Google Flow) a plné Nano Banana 3 prompty pre všetkých
 * 59 archetypových/čatových kariet (19 druhov strojov + 25 strieborných + 15 zlatých čiat) + 5 trofejí + 9 stavieb.
 */
export const DEFAULT_STUDIO_PROMPTS = Object.freeze({
  // === 19 KARIET STROJOV (Prvé úlovky ★) ===
  first_bager: makePreset(
    'Žltý pásový bager naberá mokrú hlinu a kamene pri čistom lesnom potoku v rannom slnku.',
    'Heroic yellow tracked hydraulic excavator dipping its bucket into a shallow pebble creek at a sunlit pine forest edge, sparkling water droplets and warm morning rays.'
  ),
  first_sklapac: makePreset(
    'Silný oranžovo-žltý stavebný sklápač vysýpa náklad štrku na slnečnom stavenisku.',
    'Sturdy heavy construction tipper dump truck with raised bed tipping golden gravel on a sunlit hillside work site with soft clouds above.'
  ),
  first_nakladac: makePreset(
    'Žltý kolesový čelný nakladač s plnou lyžicou štrku prechádza cez slnečný stavebný dvor.',
    'Powerful yellow articulated front wheel loader carrying a heaped bucket of quarry gravel across a bright sunlit yard with pine hills behind.'
  ),
  first_buldozer: makePreset(
    'Mohutný žltý pásový buldozér so širokou oceľovou radlicou hrnie hlinu a kamene na slnečnom stavenisku.',
    'Heroic yellow crawler bulldozer with wide heavy steel front dozer blade and rear ripper pushing rich earth across a sunlit hillside construction site with pine forests in the background.'
  ),
  first_domiesavac: makePreset(
    'Domiešavač betónu s pruhovaným bubnom vylieva čerstvý betón do dreveného debnenia.',
    'Friendly classic concrete mixer truck with blue-and-white striped rotating drum pouring fresh concrete down a metal chute at a neat sunny construction site.'
  ),
  first_kamion: makePreset(
    'Valníkový kamión s hydraulickou rukou vykladá palety dreva na slnečnom dvore.',
    'European flatbed truck equipped with a red hydraulic knuckle-boom crane lifting strapped timber pallets in a sunlit country supply yard.'
  ),
  first_vozik: makePreset(
    'Kompaktný oranžový vysokozdvižný vozík dvíha drevenú paletu s tehlami pred skladom.',
    'Cheerful orange counterbalance forklift carefully lifting a wooden pallet of bricks outside a bright sunlit timber warehouse.'
  ),
  first_valec: makePreset(
    'Žltý cestný valec s hladkým oceľovým bubnom valcuje čerstvý tmavý asfalt na dedinskej ceste.',
    'Bright yellow vibratory road roller compacting fresh smooth dark asphalt along a scenic European country lane lined with wildflowers.'
  ),
  first_finiser: makePreset(
    'Asfaltový finišer kladie rovný čerstvý pás cesty obklopený jemným ranným oparom.',
    'Modern tracked asphalt paver laying a crisp dark fresh roadway ribbon with gentle warm steam rising in sunlit morning air.'
  ),
  first_zeriav: makePreset(
    'Vysoký autožeriav s vysunutým teleskopickým ramenom dvíha nosník k modrej oblohe.',
    'Tall yellow-and-red mobile telescopic crane extending its boom gracefully into a bright pastel sky while hoisting a wooden roof truss.'
  ),
  first_plosina: makePreset(
    'Modrá vysokozdvižná pracovná plošina s ramenom siaha k vrcholu pouličnej lampy.',
    'Articulated blue aerial boom lift extending its basket toward a charming European street lamp beside pastel townhouses in warm morning sun.'
  ),
  first_pluh: makePreset(
    'Oranžový snežný pluh rozhŕňa čerstvý biely sneh na horskej ceste medzi smrekmi.',
    'Bright orange municipal snowplow truck pushing a sparkling wave of powdery snow off a winding alpine forest road on a sunny winter morning.'
  ),
  first_ratrak: makePreset(
    'Červený pásový ratrak upravuje menčestrovú zjazdovku vysoko v zasnežených horách.',
    'Bold red tracked snowcat groomer smoothing crisp corduroy ski tracks up a sunlit snowy mountain slope surrounded by frosted spruces.'
  ),
  first_smetiarske: makePreset(
    'Zelené smetiarske auto na čistej rannej ulici obklopené farebnými domčekmi.',
    'Cheerful green municipal refuse collection truck parked along a tidy sunny European cobblestone street with flower boxes and colorful facades.'
  ),
  first_zametacie: makePreset(
    'Kompaktné bielo-oranžové zametacie auto s rotujúcimi kefami čistí mestské námestie.',
    'Compact white-and-orange street sweeper with spinning round front brushes polishing a sunlit European town square.'
  ),
  first_traktor: makePreset(
    'Zelený poľnohospodársky traktor s veľkými kolesami ide po poľnej ceste medzi lúkami.',
    'Classic vibrant green farm tractor with big treaded tires driving along a sunlit country lane bordered by golden meadows and rolling hills.'
  ),
  first_kombajn: makePreset(
    'Veľký žltý kombajn žne zlaté obilie na širokom letnom poli pod jasnou oblohou.',
    'Impressive golden-yellow combine harvester reaping ripe wheat across a sweeping sunlit summer field with distant village hills.'
  ),
  first_lesny_traktor: makePreset(
    'Robustný lesný traktor s drapákom nakladá čerstvú guľatinu na lesnej čistinke.',
    'Rugged green-and-yellow forestry forwarder tractor using its grapple crane to lift spruce logs in a sunlit mountain pine clearing.'
  ),
  first_zvoz_dreva: makePreset(
    'Nákladné auto na zvoz dreva s klanicami a naloženými kmeňmi ide po horskej ceste.',
    'Heavy timber logging truck with red stakes carrying neatly stacked pine logs along a sunlit forested mountain road.'
  ),

  // === 25 STRIEBORNÝCH KARIET ČIAT (★★, 2 stroje) ===
  excavation_duo: makePreset(
    'Žltý pásový bager naberá hlinu zo stavebnej jamy a nakladá ju do oranžového sklápača.',
    'Yellow tracked excavator scooping rich earth from a foundation trench and loading it into an orange tipper dump truck on a sunny hillside site.'
  ),
  loading_crew: makePreset(
    'Čelný nakladač naberá kopu štrku a sype ho na korbu čakaného sklápača v lome.',
    'Yellow articulated wheel loader lifting a bucket of gravel into a heavy tipper dump truck in a bright sunlit quarry yard.'
  ),
  material_transport: makePreset(
    'Valníkový kamión s paletami tehál a vysokozdvižný vozík pri vykládke v sklade.',
    'Flatbed cargo truck loaded with brick pallets while an orange forklift carefully lifts a pallet off the side deck at a sunny supply yard.'
  ),
  concrete_crew: makePreset(
    'Domiešavač vylieva čerstvý betón do základov a vedľa stojí sklápač s pieskom.',
    'Striped concrete mixer truck pouring fresh concrete into wooden forms alongside a dump truck delivering sand on a tidy sunny plot.'
  ),
  road_crew: makePreset(
    'Asfaltový finišer kladie tmavý pás cesty a za ním ide žltý cestný valec.',
    'Asphalt paver laying a fresh dark roadway strip while a bright yellow twin-drum road roller compacts it behind along green hills.'
  ),
  height_work: makePreset(
    'Autožeriav s vysunutým ramenom dvíha nosník a vedľa pracuje zdvíhacia plošina.',
    'Mobile telescopic crane hoisting a timber beam while a blue articulated aerial work platform rises beside a new sunlit building frame.'
  ),
  winter_patrol: makePreset(
    'Oranžový snežný pluh čistí horskú cestu a červený ratrak upravuje biely svah za ním.',
    'Orange snowplow clearing an alpine road while a red tracked snowcat grooms snowy ski slopes in the sunlit pine forest behind.'
  ),
  clean_city: makePreset(
    'Zelené smetiarske auto a kompaktné zametacie auto na čistej slnečnej ulici.',
    'Cheerful green garbage truck and compact orange-white street sweeper cleaning a sunny European cobblestone town square.'
  ),
  field_crew: makePreset(
    'Veľký kombajn žne obilie a vedľa neho ide zelený traktor s vlečkou.',
    'Golden combine harvester cutting ripe wheat alongside a bright green farm tractor pulling a grain trailer in a sunlit summer field.'
  ),
  forest_crew: makePreset(
    'Lesný traktor nakladá guľatinu na nákladné auto na zvoz dreva na horskej čistinke.',
    'Forestry forwarder tractor loading fresh spruce logs onto a timber logging truck in a sunlit mountain pine clearing.'
  ),
  earthworks_duo: makePreset(
    'Bager vykopáva svah a čelný nakladač rozhŕňa zeminu na veľkom stavenisku.',
    'Tracked excavator shaping a terraced earth bank while a yellow wheel loader grades loose soil across a sunlit construction site.'
  ),
  road_prep: makePreset(
    'Čelný nakladač rozhŕňa štrkový podklad a cestný valec ho utláča pred asfaltovaním.',
    'Wheel loader spreading crushed stone road base while a yellow vibratory roller compacts the gravel track beneath a bright sky.'
  ),
  asphalt_haul: makePreset(
    'Sklápač vysýpa horúcu asfaltovú zmes priamo do zásobníka cestného finišera.',
    'Tipper dump truck backing up smoothly to feed warm asphalt into the hopper of a tracked road paver on a sunlit country highway.'
  ),
  concrete_lift: makePreset(
    'Domiešavač plní betónovú nádobu a vysoký žeriav ju dvíha nad rozostavanú budovu.',
    'Concrete mixer truck filling a suspended concrete skip bucket while a tall mobile crane hoists it above a sunlit concrete structure.'
  ),
  site_convoy: makePreset(
    'Kamión s paletami a stavebný sklápač idú za sebou po príjazdovej ceste na stavbu.',
    'Sturdy flatbed supply truck and orange tipper dump truck rolling in convoy along a sunlit gravel construction access road.'
  ),
  pothole_repair: makePreset(
    'Zametacie auto vymetá prach z cesty a cestný valec utláča čerstvú opravu výtlku.',
    'Compact street sweeper brushing a neighborhood lane clean while a yellow road roller smooths a neat fresh asphalt patch nearby.'
  ),
  street_maintenance: makePreset(
    'Vysokozdvižná plošina opravuje pouličnú lampu a pod ňou zametacie auto čistí ulicu.',
    'Blue aerial boom lift servicing an ornate street lamp while a neat street sweeper brushes autumn leaves along the sunny boulevard below.'
  ),
  recycling_yard: makePreset(
    'Smetiarske auto pri kontajneroch a vysokozdvižný vozík ukladá balíky triedeného papiera.',
    'Green municipal recycling truck beside color-coded bins while an orange forklift neatly stacks bound cardboard bales in a tidy yard.'
  ),
  winter_roads: makePreset(
    'Snežný pluh odhŕňa hlboký závej a sklápač odváža naložený sneh z horského priesmyku.',
    'Orange municipal snowplow clearing snowbanks while a sturdy dump truck hauls heaped snow away along a bright winter village road.'
  ),
  village_work: makePreset(
    'Zelený traktor s vlečkou a malý žltý bager spolu kopú záhradný rybník na dedine.',
    'Friendly green village tractor with trailer partnering with a compact yellow excavator digging a sunny farmyard ditch beside wooden fences.'
  ),
  farm_yard: makePreset(
    'Traktor a čelný nakladač nakladajú zlaté balíky sena na slnečnom gazdovskom dvore.',
    'Green agricultural tractor and nimble wheel loader moving golden hay bales across a sunlit cobblestone farmhouse courtyard.'
  ),
  harvest_haul: makePreset(
    'Kombajn sype prúd zlatého zrna z výložníka priamo do veľkého sklápača na poli.',
    'Combine harvester unloading a golden stream of grain from its auger straight into a waiting tipper truck on a sunlit harvest field.'
  ),
  forest_edge: makePreset(
    'Lesný traktor a poľný traktor spolu vyťahujú popadané kmene z okraja lesa.',
    'Forestry tractor and green farm tractor working together at a sunny woodland meadow edge moving neatly cut timber logs.'
  ),
  sawmill_crew: makePreset(
    'Auto na zvoz dreva priváža kmene na pílu a vysokozdvižný vozík ukladá narezané dosky.',
    'Timber logging truck delivering pine logs to a sunlit wooden sawmill while an orange forklift stacks fresh pale lumber boards.'
  ),
  foundation_pour: makePreset(
    'Bager dokončuje výkop základových pásov a domiešavač do nich vylieva prvý betón.',
    'Yellow excavator finishing clean foundation trenches while a striped concrete mixer truck pours fresh concrete into the forms beside it.'
  ),

  // === 15 ZLATÝCH KARIET ČIAT (★★★, 3 stroje) ===
  heavy_trio: makePreset(
    'Mohutný pásový bager, čelný nakladač a veľký sklápač spolu pracujú na veľkom stavenisku.',
    'Heroic heavy construction trio on a grand sunlit site: tracked yellow excavator, articulated wheel loader, and big orange tipper dump truck working in harmony.'
  ),
  foundation_team: makePreset(
    'Domiešavač, sklápač a pásový bager spoločne budujú pevné základy veľkej stavby.',
    'Complete foundation crew in golden sunlight: concrete mixer truck pouring footings, tipper truck hauling gravel, and tracked excavator digging beside timber forms.'
  ),
  highway_pavers: makePreset(
    'Finišer kladie široký asfalt, sklápač ho zásobuje a cestný valec uhládza novú diaľnicu.',
    'Grand highway paving trio: dump truck feeding an asphalt paver laying wide fresh pavement while a yellow road roller compacts the lane across green valleys.'
  ),
  tower_assembly: makePreset(
    'Autožeriav dvíha oceľový diel z kamiónu a vysokozdvižná plošina pomáha pri montáži vo výške.',
    'Tall mobile crane lifting a beam off a flatbed truck while a blue aerial boom lift assists workers high on a sunlit timber-and-steel tower frame.'
  ),
  alpine_rescue: makePreset(
    'Snežný pluh, červený ratrak a sklápač spolu otvárajú zasneženú horskú cestu v Alpách.',
    'Alpine winter service trio in crisp sunshine: orange snowplow clearing the pass, red snowcat grooming the slope above, and dump truck hauling snow along pine ridges.'
  ),
  urban_care: makePreset(
    'Smetiarske auto, zametacie auto a zdvíhacia plošina spolu skrášľujú slnečné mestské námestie.',
    'Cheerful municipal care trio in a bright European town square: green garbage truck, orange-white street sweeper, and blue aerial lift decorating street lamps.'
  ),
  grain_harvest: makePreset(
    'Kombajn, zelený traktor a veľký sklápač v plnom nasadení na rozľahlom zlatom poli.',
    'Grand summer harvest campaign: combine harvester reaping golden wheat, green farm tractor towing a trailer, and tipper truck loading grain beneath warm sunny skies.'
  ),
  deep_forest: makePreset(
    'Lesný traktor, auto na zvoz dreva a poľný traktor na horskej ceste v hlbokom smrekovom lese.',
    'Deep alpine forestry expedition: forwarder tractor loading logs onto a timber logging truck with a sturdy green tractor assisting along a sunlit pine mountain trail.'
  ),
  structural_build: makePreset(
    'Žeriav, domiešavač a vysokozdvižný vozík spolu stavajú poschodia novej modernej budovy.',
    'Bustling structural building trio: tall mobile crane hoisting steel, striped concrete mixer truck pouring concrete, and orange forklift moving brick pallets in sunny light.'
  ),
  highway_base: makePreset(
    'Bager, čelný nakladač a cestný valec budujú vysoký štrkový násyp novej diaľnice.',
    'Earthworks highway base trio: tracked excavator cutting the embankment, wheel loader spreading gravel layers, and yellow roller compacting the wide sunlit roadbed.'
  ),
  logistics_yard: makePreset(
    'Kamión s rukou, vysokozdvižný vozík a čelný nakladač organizujú rušný stavebný dvor.',
    'Busy sunny logistics yard trio: flatbed crane truck unloading pallets, orange forklift stacking crates, and yellow wheel loader scooping sand piles.'
  ),
  spring_roads: makePreset(
    'Pluh s radlicou, zametacie auto a cestný valec na jar čistia a opravujú cesty po zime.',
    'Spring road renewal trio in bright morning sun: municipal plow truck clearing gravel, compact street sweeper brushing the curb, and road roller smoothing fresh tarmac.'
  ),
  modern_sawmill: makePreset(
    'Auto na zvoz dreva, vysokozdvižný vozík a čelný nakladač na slnečnej modernej píle.',
    'Modern sunlit timber sawmill trio: logging truck arriving with pine trunks, orange forklift stacking cut boards, and wheel loader moving woodchips.'
  ),
  sorting_center: makePreset(
    'Smetiarske auto, vysokozdvižný vozík a valníkový kamión v čistom recyklačnom centre.',
    'Clean modern sorting center trio: green refuse truck unloading recyclables, forklift organizing neat bales, and flatbed truck ready for transport in bright daylight.'
  ),
  farm_estate: makePreset(
    'Kombajn, traktor a čelný nakladač pracujú spolu na veľkom slnečnom hospodárskom dvore.',
    'Bustling countryside farm estate trio: golden combine harvester in the field edge, green tractor with wagon, and wheel loader stacking hay bales by a red timber barn.'
  ),

  // === 5 TROFEJNÝCH PEČATÍ ===
  'prvy-ulovok': makePreset(
    'Zlatý fotoaparát a prvý malý žltý bager stojaci na slnečnom podstavci s vavrínovým vencom.',
    'Charming emblem scene of a gleaming yellow mini excavator parked on a sunlit cobblestone pedestal surrounded by golden laurel leaves and warm sparkles.'
  ),
  'flotila-znacky': makePreset(
    'Štyri zladené pracovné stroje rovnakej značky zaparkované v úhľadnom polkruhu pred drevenou garážou.',
    'Proud matching fleet of four coordinated yellow construction machines parked neatly in a sunny semicircle in front of a wooden timber garage with pennants.'
  ),
  'kral-jednej-znacky': makePreset(
    'Zlatá koruna nad veľkou prehliadkou ôsmich zladených ťažkých strojov v slnečnom depe.',
    'Majestic sunlit equipment yard showcasing a grand lineup of eight matching heavy machinery vehicles arranged in formation beneath a glowing golden crown motif.'
  ),
  'prieskumnik-okolia': makePreset(
    'Akvarelová mapa krajiny s cestami, kopcami, zlatým kompasom a drobnými strojmi na rôznych miestach.',
    'Whimsical illustrated explorer map of rolling hills, winding country roads, meadows, and villages with a gleaming brass compass rose and tiny construction vehicles.'
  ),
  'velky-sef-garaze': makePreset(
    'Veľká slnečná garáž plná rôznorodých stavebných, poľnohospodárskych a lesných strojov so zlatou prilbou.',
    'Grand bustling storybook machine garage courtyard with open wooden barn doors showcasing construction, agricultural, forestry, and municipal vehicles beneath a golden helmet crest.'
  ),

  // === 9 STAVIEB ===
  'detske-ihrisko': makePreset(
    'Slnečné drevené detské ihrisko s pieskoviskom, šmykľavkou, hojdačkami a malým bagrom dokončujúcim chodník.',
    "Joyful sunny neighborhood children's playground with a bright wooden slide, swing set, sandbox, freshly planted trees, and friendly construction crew finishing the garden path."
  ),
  'rodinny-dom': makePreset(
    'Útulný rodinný domček s červenou škridlovou strechou, novou príjazdovou cestou a záhradou.',
    'Cozy newly built European family house with warm cream walls, terracotta tiled roof, wooden pergola, freshly poured driveway, blooming garden beds, and sunny blue sky.'
  ),
  'dedinska-farma': makePreset(
    'Veľká drevená stodola, slnečné obilné polia, balíky slamy a lesný okraj za farmou.',
    'Idyllic countryside family farm with a big red-and-timber barn, stone courtyard, golden hay bales in sunlit fields, wooden fence, orchard trees, and forested hills.'
  ),
  'mestska-ulica': makePreset(
    'Čistá farebná mestská ulica s novým asfaltom, lampami, stromoradím a farebnými domčekmi.',
    'Lively freshly paved European town street lined with pastel storybook facades, clean sidewalks, ornate street lamps, young green avenue trees, and white crosswalk markings.'
  ),
  'nova-dialnica': makePreset(
    'Široká moderná štvorprúdová diaľnica s elegantným mostom ponad zelené údolie.',
    'Sweeping brand-new four-lane highway curving gracefully across a picturesque green valley on a clean concrete viaduct bridge with distant blue mountain peaks.'
  ),
  'horske-stredisko': makePreset(
    'Zasnežené alpské stredisko s drevenými chatami, lanovkou a upravenými zjazdovkami.',
    'Enchanting sunny alpine ski resort with cozy timber chalets, glowing warm windows, gondola cable car rising up snowy pine-covered slopes, and freshly groomed ski trails.'
  ),
  mrakodrap: makePreset(
    'Vysoký moderný presklený mrakodrap s architektonickými terasami a záhradami v centre mesta.',
    'Soaring sunlit contemporary skyscraper with warm sandstone-and-glass facade, lush rooftop sky gardens, wide pedestrian plaza with fountains below, and soft golden clouds.'
  ),
  'horsky-tunel-a-priehrada': makePreset(
    'Impozantná klenutá priehrada s tyrkysovou vodou a kamenný portál horského tunela v skalách.',
    'Monumental arched hydroelectric dam holding back a sparkling turquoise alpine reservoir alongside a grand arched mountain highway tunnel carved into sunlit granite cliffs.'
  ),
  'velka-metropola': makePreset(
    'Panoráma žiarivého mesta budúcnosti s mostami, zelenými parkami, vežami a čistými bulvármi.',
    'Breathtaking panoramic storybook metropolis of the future bathed in golden sunrise light: suspension bridges, green riverside parks, gleaming towers, and tidy boulevards.'
  ),
});

function normalizePathKey(rawPath) {
  if (typeof rawPath !== 'string') return '';
  const trimmed = rawPath.trim();
  if (!trimmed) return '';
  const withoutPublic = trimmed.replace(/^\/?public\//i, '/');
  return withoutPublic.startsWith('/') ? withoutPublic : `/${withoutPublic}`;
}

export function slugifyStudioId(rawText) {
  const base = String(rawText || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || 'novy_navrh';
}

export function getExpectedArtFolderForKind(kind) {
  if (kind === 'trophy') return 'trophies';
  if (kind === 'building') return 'buildings';
  return 'art';
}

export function buildDefaultPromptsForDraft(draft = {}) {
  const name = draft.name || 'Nová karta';
  const kind = draft.kind || 'crew';
  const desc = draft.description || '';
  const slotLabels = Array.isArray(draft.slots)
    ? draft.slots.map((s) => s.label).filter(Boolean).join(' a ')
    : '';

  if (kind === 'building') {
    const shortScene =
      desc || `Slnečná akvarelová stavba „${name}“ zasadená do krajiny Garáže strojov.`;
    return {
      shortScene,
      fullPrompt: `Storybook architectural scene of "${name}" (${shortScene}) with warm European details and lively surroundings. ${WATERCOLOR_STYLE_ANCHOR}`,
    };
  }
  if (kind === 'trophy') {
    const shortScene =
      desc || `Slávnostná zberateľská pečať „${name}“ so zlatým odleskom a strojmi v pozadí.`;
    return {
      shortScene,
      fullPrompt: `Celebratory collectible trophy emblem scene for "${name}" (${shortScene}), golden laurel accents and glowing warm highlights. ${WATERCOLOR_STYLE_ANCHOR}`,
    };
  }
  if (kind === 'machine') {
    const shortScene =
      desc || `Hrdinský portrét stroja „${name}“ v akcii na slnečnom pracovisku.`;
    return {
      shortScene,
      fullPrompt: `Heroic single working machine portrait for "${name}": ${shortScene} Clear silhouette in warm morning light. ${WATERCOLOR_STYLE_ANCHOR}`,
    };
  }
  const shortScene =
    desc ||
    (slotLabels
      ? `${slotLabels} spolupracujú na slnečnom pracovisku v akvarelovom štýle.`
      : `Pracovná čata „${name}“ pri akcii na slnečnom stavenisku.`);
  return {
    shortScene,
    fullPrompt: `Working machinery crew scene for "${name}": ${shortScene} Clear silhouettes of the vehicles in harmonious action. ${WATERCOLOR_STYLE_ANCHOR}`,
  };
}

export function normalizeCustomDraft(raw, categories = []) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim();
  if (!name) return null;

  const allowedKinds = new Set(['machine', 'crew', 'trophy', 'building']);
  const draftKind = allowedKinds.has(raw.draftKind)
    ? raw.draftKind
    : allowedKinds.has(raw.kind) && raw.kind !== 'draft'
    ? raw.kind
    : 'crew';

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_')
      : `draft_${slugifyStudioId(name)}`;

  const rarity = ['bronze', 'silver', 'gold', 'diamond'].includes(
    String(raw.rarity || '').toLowerCase()
  )
    ? String(raw.rarity).toLowerCase()
    : draftKind === 'machine'
    ? 'bronze'
    : 'silver';

  const folder = getExpectedArtFolderForKind(draftKind);
  const rawArt = normalizePathKey(raw.expectedArtPath || raw.art || '');
  const expectedArtPath =
    rawArt && rawArt.startsWith('/cards/')
      ? rawArt
      : `/cards/${folder}/${id.replace(/^draft[_-]/, '').replace(/-/g, '_')}.webp`;

  const catById = new Map(
    (Array.isArray(categories) ? categories : []).map((c) => [c.icon, c])
  );

  const rawSlots = Array.isArray(raw.slots) ? raw.slots : [];
  const slots = rawSlots
    .map((slot, idx) => {
      if (typeof slot === 'string') {
        const subMeta = catById.get(slot);
        return {
          id: subMeta ? slugifyStudioId(subMeta.name) : `slot_${idx + 1}`,
          label: subMeta?.name || slot,
          subcategoryIds: [slot],
          medallion: `/cards/medallions/${slugifyStudioId(subMeta?.name || slot).replace(/_/g, '-')}.png`,
        };
      }
      if (!slot || typeof slot !== 'object') return null;
      const subcategoryIds = Array.isArray(slot.subcategoryIds)
        ? slot.subcategoryIds.filter((s) => typeof s === 'string' && s.trim())
        : [];
      const firstMeta = subcategoryIds.length > 0 ? catById.get(subcategoryIds[0]) : null;
      const label =
        String(slot.label || '').trim() || firstMeta?.name || `Slot ${idx + 1}`;
      const medPath =
        normalizePathKey(slot.medallion || '') ||
        `/cards/medallions/${slugifyStudioId(label).replace(/_/g, '-')}.png`;
      return {
        id: String(slot.id || '').trim() || slugifyStudioId(label),
        label,
        subcategoryIds,
        medallion: medPath,
      };
    })
    .filter(Boolean);

  return {
    id,
    name,
    draftKind,
    emoji:
      String(raw.emoji || '').trim() ||
      (draftKind === 'building'
        ? '🏗️'
        : draftKind === 'trophy'
        ? '🏅'
        : draftKind === 'machine'
        ? '🚜'
        : '🃏'),
    rarity,
    description: String(raw.description || '').trim(),
    expectedArtPath,
    slots,
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

function normalizeManifestFiles(fileManifest) {
  const rawList = Array.isArray(fileManifest)
    ? fileManifest
    : Array.isArray(fileManifest?.files)
    ? fileManifest.files
    : [];

  return rawList
    .filter((f) => f && typeof f === 'object' && typeof f.path === 'string')
    .map((f) => {
      const cleanPath = normalizePathKey(f.path);
      const sizeBytes = Math.max(0, Number(f.sizeBytes) || 0);
      const parts = cleanPath.split('/').filter(Boolean);
      const folder = f.folder || (parts[0] === 'cards' ? parts[1] || '' : '');
      const name = f.name || parts[parts.length - 1] || cleanPath;
      return {
        path: cleanPath,
        name,
        folder,
        sizeBytes,
        sizeKb: Math.max(1, Math.round(sizeBytes / 1024)),
        ext: f.ext || (name.includes('.') ? `.${name.split('.').pop().toLowerCase()}` : ''),
      };
    });
}

/**
 * Spojí všetkých 58 kariet (18 bronzových kariet strojov + 40 strieborných/zlatých čiat),
 * trofeje, stavby a vlastné návrhy so živým manifestom súborov v `public/cards/`.
 */
export function buildStudioItems({
  machineCards = [],
  crewCards = [],
  trophyCards = [],
  buildings = [],
  categories = [],
  fileManifest = { files: [] },
  customDrafts = [],
  promptOverrides = {},
} = {}) {
  const manifestFiles = normalizeManifestFiles(fileManifest);
  const fileByPath = new Map(manifestFiles.map((f) => [f.path, f]));
  const overrides =
    promptOverrides && typeof promptOverrides === 'object' ? promptOverrides : {};

  const referencedInCodePaths = new Set([
    ...Object.values(CARD_FRAME_BY_RARITY).map(normalizePathKey),
    normalizePathKey(MEDALLION_RING_PATH),
  ]);

  const items = [];
  const existingCodeIds = new Set();

  const resolvePrompts = (id, fallbackObj, fallbackPresetKey = null) => {
    const preset =
      DEFAULT_STUDIO_PROMPTS[id] ||
      (fallbackPresetKey ? DEFAULT_STUDIO_PROMPTS[fallbackPresetKey] : null) ||
      fallbackObj;
    const override = overrides[id] && typeof overrides[id] === 'object' ? overrides[id] : null;
    const shortScene =
      typeof override?.shortScene === 'string'
        ? override.shortScene
        : preset.shortScene || '';
    const fullPrompt =
      typeof override?.fullPrompt === 'string'
        ? override.fullPrompt
        : preset.fullPrompt || '';
    const hasCustomPromptOverride = Boolean(
      override &&
        ((typeof override.shortScene === 'string' &&
          override.shortScene !== (preset.shortScene || '')) ||
          (typeof override.fullPrompt === 'string' &&
            override.fullPrompt !== (preset.fullPrompt || '')))
    );
    return {
      shortScene,
      fullPrompt,
      defaultShortScene: preset.shortScene || '',
      defaultFullPrompt: preset.fullPrompt || '',
      hasCustomPromptOverride,
    };
  };

  const pushCardRecord = (card, explicitKind) => {
    if (!card?.id || existingCodeIds.has(card.id)) return;
    existingCodeIds.add(card.id);
    const kind = explicitKind || (card.kind === 'machine' ? 'machine' : 'crew');
    const primaryArtPath = card.primaryArt ? normalizePathKey(card.primaryArt) : '';
    const fallbackArtPath = normalizePathKey(
      card.art || `/cards/art/${card.id.replace(/-/g, '_')}.webp`
    );
    const primaryFileInfo = primaryArtPath ? fileByPath.get(primaryArtPath) || null : null;
    const expectedArtPath = primaryArtPath && primaryFileInfo ? primaryArtPath : fallbackArtPath;
    if (primaryArtPath) referencedInCodePaths.add(primaryArtPath);
    if (fallbackArtPath) referencedInCodePaths.add(fallbackArtPath);

    const artFileInfo = primaryFileInfo || fileByPath.get(fallbackArtPath) || null;
    const artExists = Boolean(artFileInfo);

    const slots = (Array.isArray(card.slots) ? card.slots : []).map((slot) => {
      const medPath = normalizePathKey(slot.medallion || '');
      if (medPath) referencedInCodePaths.add(medPath);
      const medFile = medPath ? fileByPath.get(medPath) || null : null;
      return {
        id: slot.id,
        label: slot.label,
        subcategoryIds: Array.isArray(slot.subcategoryIds) ? [...slot.subcategoryIds] : [],
        medallionPath: medPath,
        medallionExists: Boolean(medFile),
        medallionFileInfo: medFile,
      };
    });
    const missingMedallions = slots
      .filter((s) => !s.medallionExists)
      .map((s) => s.medallionPath || s.label);

    const fallbackPresetKey =
      kind === 'machine' && card.archetypeId ? `first_${card.archetypeId}` : null;
    const prompts = resolvePrompts(
      card.id,
      buildDefaultPromptsForDraft({ ...card, kind }),
      fallbackPresetKey
    );

    items.push({
      id: card.id,
      kind,
      draftKind: kind,
      name: card.name,
      categoryTitle: card.categoryTitle || card.name,
      specBadge: card.specBadge || '',
      domain: card.domain || null,
      stars: Number.isFinite(card.stars) ? card.stars : null,
      sizeClass: card.sizeClass || null,
      setId: card.setId || null,
      setName: card.setName || '',
      emoji: card.emoji || (kind === 'machine' ? '🚜' : '🃏'),
      rarity: card.rarity || (kind === 'machine' ? 'bronze' : 'silver'),
      locksMachines: kind === 'machine' ? false : card.locksMachines !== false,
      description: card.description || '',
      inCode: true,
      expectedArtPath,
      artExists,
      artFileInfo,
      slots,
      missingMedallions,
      requiredCrews: [],
      requiredTrophies: [],
      status: artExists && missingMedallions.length === 0 ? 'ready' : 'missing_art',
      ...prompts,
    });
  };

  // 1. 18 bronzových kariet strojov (Prvé úlovky ★)
  for (const card of Array.isArray(machineCards) ? machineCards : []) {
    pushCardRecord(card, 'machine');
  }

  // 2. 40 strieborných & zlatých kariet čiat (★★ / ★★★)
  for (const card of Array.isArray(crewCards) ? crewCards : []) {
    pushCardRecord(card, card.kind === 'machine' ? 'machine' : 'crew');
  }

  // 3. 5 trofejných pečatí
  for (const trophy of Array.isArray(trophyCards) ? trophyCards : []) {
    if (!trophy?.id || existingCodeIds.has(trophy.id)) continue;
    existingCodeIds.add(trophy.id);
    const expectedArtPath = normalizePathKey(
      trophy.art || `/cards/trophies/${trophy.id.replace(/-/g, '_')}.webp`
    );
    referencedInCodePaths.add(expectedArtPath);

    const artFileInfo = fileByPath.get(expectedArtPath) || null;
    const artExists = Boolean(artFileInfo);
    const prompts = resolvePrompts(
      trophy.id,
      buildDefaultPromptsForDraft({ ...trophy, kind: 'trophy' })
    );

    items.push({
      id: trophy.id,
      kind: 'trophy',
      draftKind: 'trophy',
      name: trophy.name,
      emoji: trophy.emoji || '🏅',
      rarity: trophy.rarity || 'diamond',
      locksMachines: false,
      description: trophy.description || '',
      target: trophy.target || null,
      inCode: true,
      expectedArtPath,
      artExists,
      artFileInfo,
      slots: [],
      missingMedallions: [],
      requiredCrews: [],
      requiredTrophies: [],
      status: artExists ? 'ready' : 'missing_art',
      ...prompts,
    });
  }

  // 4. 9 stavieb
  for (const building of Array.isArray(buildings) ? buildings : []) {
    if (!building?.id || existingCodeIds.has(building.id)) continue;
    existingCodeIds.add(building.id);
    const expectedArtPath = normalizePathKey(
      building.art || `/cards/buildings/${building.id.replace(/-/g, '_')}.webp`
    );
    referencedInCodePaths.add(expectedArtPath);

    const artFileInfo = fileByPath.get(expectedArtPath) || null;
    const artExists = Boolean(artFileInfo);
    const prompts = resolvePrompts(
      building.id,
      buildDefaultPromptsForDraft({ ...building, kind: 'building' })
    );

    items.push({
      id: building.id,
      kind: 'building',
      draftKind: 'building',
      name: building.name,
      emoji: building.emoji || '🏗️',
      rarity: building.tier >= 7 ? 'gold' : building.tier >= 4 ? 'silver' : 'bronze',
      tier: building.tier || 1,
      freeSlotsBonus: building.freeSlotsBonus || 0,
      locksMachines: false,
      description: building.description || '',
      inCode: true,
      expectedArtPath,
      artExists,
      artFileInfo,
      slots: [],
      missingMedallions: [],
      requiredCrews: Array.isArray(building.requiredCrews) ? building.requiredCrews : [],
      requiredTrophies: Array.isArray(building.requiredTrophies)
        ? building.requiredTrophies
        : [],
      status: artExists ? 'ready' : 'missing_art',
      ...prompts,
    });
  }

  // 5. Vlastné nezaradené návrhy z localStorage
  for (const rawDraft of Array.isArray(customDrafts) ? customDrafts : []) {
    const draft = normalizeCustomDraft(rawDraft, categories);
    if (!draft || existingCodeIds.has(draft.id)) continue;

    const artFileInfo = fileByPath.get(draft.expectedArtPath) || null;
    const artExists = Boolean(artFileInfo);

    const slots = draft.slots.map((slot) => {
      const medPath = normalizePathKey(slot.medallion || '');
      const medFile = medPath ? fileByPath.get(medPath) || null : null;
      return {
        id: slot.id,
        label: slot.label,
        subcategoryIds: [...slot.subcategoryIds],
        medallionPath: medPath,
        medallionExists: Boolean(medFile),
        medallionFileInfo: medFile,
      };
    });
    const missingMedallions = slots
      .filter((s) => !s.medallionExists)
      .map((s) => s.medallionPath || s.label);

    const prompts = resolvePrompts(
      draft.id,
      buildDefaultPromptsForDraft({ ...draft, kind: draft.draftKind })
    );

    items.push({
      id: draft.id,
      kind: 'draft',
      draftKind: draft.draftKind,
      name: draft.name,
      emoji: draft.emoji,
      rarity: draft.rarity,
      locksMachines: draft.draftKind === 'crew',
      description: draft.description,
      inCode: false,
      expectedArtPath: draft.expectedArtPath,
      artExists,
      artFileInfo,
      slots,
      missingMedallions,
      requiredCrews: [],
      requiredTrophies: [],
      status: 'draft',
      createdAt: draft.createdAt,
      updatedAt: draft.updatedAt,
      ...prompts,
    });
  }

  const orphanFiles = manifestFiles.filter((f) => !referencedInCodePaths.has(f.path));

  const frames = [
    ...Object.entries(CARD_FRAME_BY_RARITY).map(([rarity, framePath]) => {
      const clean = normalizePathKey(framePath);
      const fileInfo = fileByPath.get(clean) || null;
      return {
        id: `frame-${rarity}`,
        label: `Rámik (${rarity})`,
        path: clean,
        exists: Boolean(fileInfo),
        fileInfo,
      };
    }),
    (() => {
      const clean = normalizePathKey(MEDALLION_RING_PATH);
      const fileInfo = fileByPath.get(clean) || null;
      return {
        id: 'medallion-ring',
        label: 'Kruh medailónu',
        path: clean,
        exists: Boolean(fileInfo),
        fileInfo,
      };
    })(),
  ];

  const inCodeItems = items.filter((item) => item.inCode);
  const readyInCodeCount = inCodeItems.filter(
    (item) => item.artExists && item.missingMedallions.length === 0
  ).length;
  const missingArtCount = inCodeItems.filter((item) => !item.artExists).length;
  const missingMedallionsSet = new Set();
  for (const item of inCodeItems) {
    for (const m of item.missingMedallions) missingMedallionsSet.add(m);
  }

  const summary = {
    totalItems: items.length,
    totalInCode: inCodeItems.length,
    totalDrafts: items.filter((item) => !item.inCode).length,
    readyCount: readyInCodeCount,
    missingArtCount,
    missingMedallionsCount: missingMedallionsSet.size,
    missingMedallionsList: [...missingMedallionsSet],
    orphanCount: orphanFiles.length,
    countsByKind: {
      machine: items.filter((i) => i.kind === 'machine').length,
      crew: items.filter((i) => i.kind === 'crew').length,
      trophy: items.filter((i) => i.kind === 'trophy').length,
      building: items.filter((i) => i.kind === 'building').length,
      draft: items.filter((i) => i.kind === 'draft').length,
    },
  };

  return {
    items,
    orphanFiles,
    frames,
    summary,
  };
}

export function generateAntigravityPrompt(
  selectedItems = [],
  actionType = 'add_drafts_to_code',
  context = {}
) {
  const list = Array.isArray(selectedItems) ? selectedItems.filter(Boolean) : [];
  const orphanFiles = Array.isArray(context?.orphanFiles) ? context.orphanFiles : [];

  const actionHeaders = {
    add_drafts_to_code:
      'Pridaj nasledujúce nové návrhy kariet do projektu Garáž strojov (`src/cards.js`, prípadne `src/buildings.js`) v 58-kartovom systéme (bronzové bez zamykania, strieborné/zlaté s prísnym 1:1 zamykaním a prioritou gold → silver):',
    audit_missing_assets:
      'Skontroluj chýbajúce grafické podklady a nepoužité súbory v `public/cards/` pre projekt Garáž strojov a navrhni / vykonaj ich čisté zosúladenie s kódom:',
    prepare_phase_2b:
      'Priprav a implementuj Fázu 2B (zobrazenie trofejných pečatí a Staveniska / stavieb v akvarelovom UI) pre nasledujúce položky projektu Garáž strojov:',
    update_existing_cards:
      'Aktualizuj definície nasledujúcich existujúcich kariet/stavieb v kóde projektu Garáž strojov (`src/cards.js` / `src/buildings.js`):',
  };

  const intro = actionHeaders[actionType] || actionHeaders.add_drafts_to_code;
  const lines = [intro, ''];

  if (list.length === 0) {
    lines.push('- (Neboli vybrané žiadne konkrétne karty — spracuj celý aktuálny katalóg v `src/cards.js` a `src/buildings.js`.)');
  } else {
    list.forEach((item, idx) => {
      const kindLabel =
        item.kind === 'machine'
          ? 'Karta stroja (Bronz ★)'
          : item.kind === 'crew'
          ? 'Čata (★★/★★★)'
          : item.kind === 'trophy'
          ? 'Trofej'
          : item.kind === 'building'
          ? 'Stavba'
          : `Návrh (${item.draftKind || 'crew'})`;
      const diskStatus = item.artExists
        ? `Obrázok OK (${item.artFileInfo?.sizeKb || '?'} KB)`
        : `Chýba obrázok (${item.expectedArtPath})`;

      lines.push(`${idx + 1}. **${item.name}** (\`${item.id}\`, typ: ${kindLabel}, vzácnosť: \`${item.rarity || 'bronze'}\`)`);
      lines.push(`   - Stav: ${item.inCode ? 'V kóde' : 'Návrh'} | ${diskStatus}`);
      if (item.expectedArtPath) {
        lines.push(`   - Cesta grafiky: \`public${item.expectedArtPath}\``);
      }
      if (item.description) {
        lines.push(`   - Popis: ${item.description}`);
      }
      if (Array.isArray(item.slots) && item.slots.length > 0) {
        const slotDesc = item.slots
          .map(
            (s) =>
              `${s.label} [${(s.subcategoryIds || []).join(', ') || 'bez kategórie'}] → \`${
                s.medallionPath || 'chýba'
              }\` (${s.medallionExists ? 'OK' : 'CHÝBA'})`
          )
          .join('; ');
        lines.push(`   - Sloty: ${slotDesc}`);
      }
      if (Array.isArray(item.missingMedallions) && item.missingMedallions.length > 0) {
        lines.push(`   - Chýbajúce medailóny: ${item.missingMedallions.join(', ')}`);
      }
      if (item.shortScene) {
        lines.push(`   - Scéna (Google Flow): ${item.shortScene}`);
      }
    });
  }

  if (actionType === 'audit_missing_assets' && orphanFiles.length > 0) {
    lines.push('');
    lines.push('**Nepoužité súbory na disku (`public/cards/`):**');
    for (const file of orphanFiles) {
      lines.push(`- \`public${file.path}\` (${file.sizeKb} KB)`);
    }
  }

  lines.push('');
  lines.push('**Povinné pravidlá projektu (NIKDY neporušiť):**');
  lines.push("- Nijako neupravuj `api/identify.js` (zachovaj zákaz `firebase-admin`, iba REST API + `jose`, pri `gemini-4-neon` povinne `thinkingConfig: { thinkingLevel: 'low' }` a `maxOutputTokens >= 4096`).");
  lines.push('- Zachovaj všetky texty v UI v slovenčine, bronzové karty strojov bez zamykania a strieborné/zlaté čaty s prísnym 1:1 zamykaním v poradí `gold` → `silver`.');
  lines.push('- Doplň/aktualizuj unit testy v `tests/garage.test.js`, spusti `npm test` a `npm run build` a oprav prípadné chyby.');

  return lines.join('\n');
}

export function readCardsStudioStorage(
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  try {
    const raw = storage?.getItem?.(CARDS_STUDIO_STORAGE_KEY);
    if (!raw) {
      return { version: 1, customDrafts: [], promptOverrides: {} };
    }
    const parsed = JSON.parse(raw);
    return {
      version: 1,
      customDrafts: Array.isArray(parsed?.customDrafts) ? parsed.customDrafts : [],
      promptOverrides:
        parsed?.promptOverrides && typeof parsed.promptOverrides === 'object'
          ? parsed.promptOverrides
          : {},
    };
  } catch {
    return { version: 1, customDrafts: [], promptOverrides: {} };
  }
}

export function writeCardsStudioStorage(
  data,
  storage = typeof localStorage !== 'undefined' ? localStorage : null
) {
  const payload = {
    version: 1,
    customDrafts: Array.isArray(data?.customDrafts) ? data.customDrafts : [],
    promptOverrides:
      data?.promptOverrides && typeof data.promptOverrides === 'object'
        ? data.promptOverrides
        : {},
    updatedAt: Date.now(),
  };
  try {
    storage?.setItem?.(CARDS_STUDIO_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Non-fatal in private browsing / storage quota errors
  }
  return payload;
}

export function exportStudioDataJson(data = {}) {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      customDrafts: Array.isArray(data.customDrafts) ? data.customDrafts : [],
      promptOverrides:
        data.promptOverrides && typeof data.promptOverrides === 'object'
          ? data.promptOverrides
          : {},
    },
    null,
    2
  );
}

export function parseStudioImportJson(rawText, categories = []) {
  try {
    const parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Neplatný formát JSON (očakáva sa objekt).' };
    }
    const customDrafts = Array.isArray(parsed.customDrafts)
      ? parsed.customDrafts.map((d) => normalizeCustomDraft(d, categories)).filter(Boolean)
      : [];
    const promptOverrides = {};
    if (parsed.promptOverrides && typeof parsed.promptOverrides === 'object') {
      for (const [key, val] of Object.entries(parsed.promptOverrides)) {
        if (!key || !val || typeof val !== 'object') continue;
        promptOverrides[key] = {
          ...(typeof val.shortScene === 'string' ? { shortScene: val.shortScene } : {}),
          ...(typeof val.fullPrompt === 'string' ? { fullPrompt: val.fullPrompt } : {}),
        };
      }
    }
    return {
      ok: true,
      data: {
        version: 1,
        customDrafts,
        promptOverrides,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: `Nepodarilo sa načítať JSON: ${err?.message || 'neplatná syntax'}`,
    };
  }
}

export function exportStudioItemsMarkdown({ items = [], orphanFiles = [], summary = {} } = {}) {
  const machineCardsCount =
    items.filter((i) => i?.kind === 'machine' && i?.inCode !== false).length || 57;
  const lines = [
    `# Štúdio kariet a promptov – Garáž strojov (${machineCardsCount} kariet strojov)`,
    '',
    `- **Položky v kóde:** ${summary.totalInCode ?? 0}`,
    `- **Hotová grafika na disku:** ${summary.readyCount ?? 0} / ${summary.totalInCode ?? 0}`,
    `- **Chýbajúce obrázky:** ${summary.missingArtCount ?? 0}`,
    `- **Chýbajúce medailóny:** ${summary.missingMedallionsCount ?? 0}`,
    `- **Vlastné návrhy:** ${summary.totalDrafts ?? 0}`,
    `- **Nepoužité súbory v \`public/cards/\`:** ${orphanFiles.length}`,
    '',
  ];

  if (orphanFiles.length > 0) {
    lines.push('## Nepoužité súbory na disku');
    for (const file of orphanFiles) {
      lines.push(`- \`public${file.path}\` (${file.sizeKb} KB)`);
    }
    lines.push('');
  }

  lines.push('## Prehľad kariet a promptov');
  lines.push('');

  for (const item of items) {
    const statusLabel = item.artExists
      ? `Obrázok OK (${item.artFileInfo?.sizeKb || '?'} KB)`
      : 'Chýba súbor';
    lines.push(`### ${item.emoji || '🃏'} ${item.name} (\`${item.id}\`)`);
    lines.push(
      `- **Typ:** ${item.kind} | **Stav:** ${item.inCode ? 'V kóde' : 'Návrh'} | **Grafika:** ${statusLabel}`
    );
    lines.push(`- **Cesta:** \`public${item.expectedArtPath}\``);
    if (item.missingMedallions?.length > 0) {
      lines.push(`- **Chýbajúce medailóny:** ${item.missingMedallions.join(', ')}`);
    }
    lines.push(`- **Krátka scéna (Google Flow):** ${item.shortScene || '—'}`);
    lines.push(`- **Plný prompt (Nano Banana 3):** ${item.fullPrompt || '—'}`);
    lines.push('');
  }

  return lines.join('\n');
}
