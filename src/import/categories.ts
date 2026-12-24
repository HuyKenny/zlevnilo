// Which category an imported product goes to: the first rule that matches "<feed category path> <title>" wins, else
// the shop's default category. Specific rules come before broad ones (a "kryt na iPhone" is a phone accessory, not a
// phone; "zahradní nábytek" is garden, not furniture). Categories from 24. 12. 2026 (Kenny: "další kategorie, které
// lidi nakupují") follow how Czech shops and Heureka split their ranges.
import { isMedicine } from './parse.ts';

const W = '(?<!\\p{L})'; // word start (\b does not know Czech letters)
const E = '(?!\\p{L})'; // word end
const r = (s: string) => new RegExp(s.replaceAll('«', W).replaceAll('»', E), 'iu');

export const CAT_RULES: [RegExp, string][] = [
  // baby gear before electronics/beauty (baby monitors, breast pumps)
  [r('video ?baby monitor|videochůvičk|«chůvičk|odsávačka (mateřského )?mléka|breast pump|zmile cosmetics'), 'detske-zbozi'],
  [r('autosedačk|«podsedák|«isofix»'), 'autosedacky'],
  [r('«kočár(ek|ky|ku)»|«golfky»|sportovní kočár|hluboký kočár'), 'kocarky'],
  [r('přebalovac|kojeneck|«dudlík|«(plenk|pleny|plen)»|nosítko pro|dětská postýlk|«ohrádka»|jídelní židlič|lahev pro kojence|kojenecká láhev'), 'detske-zbozi'],
  [r('smartwatch|chytré hodinky|chytrý náramek|fitness náramek|niceboy watch|gps hodink|multisport|outdoorové hodinky'), 'chytre-hodinky'],
  [r('«hodinky»|chronograf|automatic\\b|powermatic'), 'hodinky'],
  [r('parfém|toaletní voda|kolínsk[áé]|eau de (parfum|toilette|cologne)'), 'parfemy'],
  [r('vitamín|vitamin|doplněk stravy|doplňky stravy|«kolagen|probiotik|omega[ -]?3|«protein|«kreatin|«bcaa»|spalovač tuků|«hořčík|«magnesium|«zinek»|multivitamin'), 'doplnky-stravy'],
  [r('řasenk|«rtěnk|make-?up|oční stín|«pudr|tvářenk|korektor|lak na nehty|gel lak|pleťov[ýáé]|pleťové sérum|krém na (obličej|oči)|odličov'), 'kosmetika'],
  [r('tělové mléko|sprchový gel'), 'krasa-zdravi'],
  [r('sonicare|zubní kartáč|ústní sprcha|oral-b|náhradní hlavic|zubní pasta|mezizubní'), 'zubni-pece'],
  [r('dětské boby|boby (twister|flash)'), 'zimni-sporty'],
  [r('sluneční brýle|fotochromatick[éá] brýle'), 'slunecni-bryle'],
  [r('«(pneu|pneumatik[ay]?)»|(?<!\\d)\\d{3}/\\d{2} ?Z?R ?\\d{2}(?!\\d)'), 'pneumatiky'],
  [r('«(kryt|pouzdro|obal)».{0,40}(iphone|galaxy|xiaomi|redmi|pixel|telefon|mobil)|ochrann[éá] sklo|tvrzen[éé] sklo|powerbank|«magsafe'), 'prislusenstvi-k-telefonum'],
  [r('pro okrasné ryby|tetra pond|krmivo pro ryby'), 'zvirata'],
  [r('aromalampa'), 'dum-zahrada'],
  [r('termo ?láhev|s miskou, talířem'), 'kuchyne'],
  [r('elektrický hrnec'), 'domaci-spotrebice'],
  // multi-range shops (Shopcom, Sportisimo): printers, hair tools, power tools
  [r('«(toner|cartridge|inkoust|tiskárn)'), 'notebooky-pocitace'],
  [r('kulmofén|«kulm[ay]?»|žehlička na vlasy'), 'domaci-spotrebice'],
  [r('šampon|kondicionér|na vlasy|barva na vlasy|vlasov[áýé] (péče|kúra|olej|sérum|maska)'), 'pece-o-vlasy'],
  // sport and outdoor before furniture, lighting and bags (spací pytel, čelovka, turistický batoh, nafukovací matrace)
  [r('«stan»|«stany»|spacák|spací pytel|karimatk|turistick[ýáé]|trekov[ýáé]|«kempin|«kemp»|«čelovk|nafukovací matrac|outdoorov[ýá] (vařič|nádobí)'), 'turistika'],
  [r('elektrokol|horské kolo|silniční kolo|krosové kolo|trek(k)?ingové kolo|«gravel|dětské kolo|«mtb»|cyklist|«cyklo|na kolo»|koloběž|helma na kolo'), 'cyklistika'],
  [r('rybář|«prut»|«pruty»|naviják|«vlasec|nástrah|«boilies|«feeder|kaprař|«wobler|třpytk'), 'rybareni'],
  [r('«lyže»|«lyží»|lyžař|lyžák|snowboard|«běžky»|sjezdov|«brusle»|hokejk|«hokej|«sáňk|«sáně»'), 'zimni-sporty'],
  [r('posilov|«čink[ay]»|kettlebell|«fitness|běžeck[ýá] pás|rotoped|eliptic|veslovací trenažér|trenažér|«jóga|podložka na cvičení|odporov[áé] gum'), 'fitness'],
  [r('«lego»'), 'lego'],
  [r('grafick[áé] kart|«(rtx|radeon|geforce)»'), 'graficke-karty'],
  [r('«(ssd|nvme)»'), 'disky-ssd'],
  [r('sluchátk'), 'sluchatka'],
  [r('playstation|«ps[45]»|«xbox|nintendo switch|herní konzol|herní ovladač|«gamepad|«steam»|klíč (steam|xbox|origin)|«(pc|ps5|xbox) hra|videohr'), 'herni-konzole-hry'],
  [r('«(televize|televizor)|smart tv|«(oled|qled|uhd|4k) tv»|\\d{2}" ?(qled|oled|led)'), 'televize'],
  [r('fotoapar|zrcadlovk|bezzrcadlovk|objektiv (canon|nikon|sony|sigma|tamron|fujifilm)|akční kamer|«gopro|«dron»|«drony»'), 'fotoaparaty'],
  [r('«notebook|«laptop|macbook|herní počítač|stolní počítač|all-in-one|chromebook|«monitor»|«tablet»|«ipad'), 'notebooky-pocitace'],
  [r('«iphone \\d{1,2}(\\s?(pro|plus|max|mini|e))*,? \\d+ ?(gb|tb)|«galaxy [asz]\\d+.{0,30}\\d+ ?gb|«redmi.{0,25}\\d+ ?gb|mobilní telefon|«smartphone'), 'mobilni-telefony'],
  [r('«kytar|«ukulele|«klavír|digitální piano|«piano»|bicí (souprava|sada)|«saxofon|«housle|«harmonik|«struny|hudební nástroj|«trubk[ay]»'), 'hudebni-nastroje'],
  [r('společensk[áé] hr|deskov[áé] hr|«puzzle»'), 'spolecenske-hry'],
  [r('vysavač|pračk|lednic|myčk[ay] nádobí|mikrovlnn|kávovar|varn[áé] konvic|«fén|žehličk|holicí strojek|zastřihovač|epilátor|tlakov[áý] čistič|vysokotlak'), 'domaci-spotrebice'],
  // home: garden before furniture, bathroom and textiles before the broad home rules
  [r('zahradn|sekačk|křovinořez|plotostřih|zavlažov|zahradní hadic|«gril|«bazén|skleník|«substrát|«osivo|«semínk|květináč|«truhlík|«pergol'), 'zahrada'],
  [r('«(pila|vrtačk[ay]|aku ?šroubovák|šroubovák|úhlová bruska|bruska|svářečk|kompresor|hoblík|frézk|kladivo)»|sada nářadí|«nářadí|«ponk|dílensk'), 'naradi'],
  [r('svítidl|«lustr|stropní světlo|«lamp[ay]»|lampičk|žárovk|led pás(ek|ka)|«reflektor|nástěnné světlo|stojací lampa'), 'osvetleni'],
  [r('umyvadl|sprchov(ý kout|á zástěna|á hlavice|ý set|á baterie)|«vana»|«vany»|vanov[áé]|baterie (umyvadlová|dřezová)|«wc»|toaletní (mísa|prkénko)|koupelnov'), 'koupelna'],
  [r('povlečení|prostěradl|ložní prádlo|přikrývk|«polštář|«deka»|«deky»|«ručník|«osušk|«záclon|«závěs|«koberec|«koberce|«plaid»'), 'bytovy-textil'],
  [r('kancelářsk[áé] (židl|křesl)|herní (židl|křesl)|ergonomick[áé] židl'), 'kancelarske-zidle'],
  [r('«matrac|«topper»|«rošt»'), 'matrace'],
  [r('sedačk|pohovk|«gauč|šatní skří|«skříň|«skříňk|«komod|«postel|jídelní stůl|konferenční stol|«botník|«regál|«křesl|«taburet|nábytek|«noční stolek|«psací stůl|«věšák'), 'nabytek'],
  [r('kuchyň|kuchyn|nádobí|«hrn(ec|ce|ek)»|pánev|pánve|příbor'), 'kuchyne'],
  [r('krmivo|granule|pro ps[ay]|pro kočk|chovatel'), 'zvirata'],
  [r('školní aktovk|«aktovka|«penál'), 'hracky'],
  [r('geomag|stavebnicový model'), 'hracky'],
  [r('hračk'), 'hracky'],
  // food and drink
  [r('«(víno|vína|whisky|whiskey|rum|vodka|vodky|gin|likér|tequila|koňak|brandy|slivovice|pálenka|destilát|prosecco|sekt|šampaňské|pivo|piva)»'), 'alkohol'],
  [r('«(káva|kávy|kávu|čaj|čaje|matcha)»|zrnková káva|mletá káva|kávové kapsle|kapsle (nespresso|dolce gusto)'), 'kava-caj'],
  // fashion: jewellery, underwear, bags
  [r('«prsten|náušnic|náhrdelník|řetízek|«náramek|«přívěs(ek|ky)|šperk|«brož'), 'sperky'],
  [r('podprsenk|kalhotky|«tanga»|spodní prádlo|«boxerky|trenýrky|«slipy»|punčoch|«ponožky|podkolenk|«župan|pyžam|noční košil|«plavky'), 'spodni-pradlo'],
  [r('«kufr|cestovní tašk|zavazadl|«batoh|batůžek|«ledvink|«kabelk|peněženk'), 'tasky-batohy'],
  [r('zážitek|zážitk|vyhlídkový let|degustac|jízda (ve|v) (ferrari|lamborghini|tanku|formuli)'), 'zazitky'],
  // footwear last: "boty" also appears in sports and toy titles that earlier rules already placed
  [r('«(boty|obuv|obuvi|tenisky|sandál[ey]?|pantofle|kotníkov[éá]|lodičky|kozačky|sněhule|žabky)»'), 'obuv'],
];

/** Category of a product from its feed category path and title, or null when no rule matches (→ the shop's default). */
export function ruleCategory(feedCategory: string | null | undefined, title: string): string | null {
  // medicines (OTC drugs of the pharmacies) by the feed's own category, the same test as the medicine notice
  if (isMedicine(feedCategory ?? '')) return 'lekarna';
  const text = `${feedCategory ?? ''} ${title}`;
  return CAT_RULES.find(([re]) => re.test(text))?.[1] ?? null;
}
