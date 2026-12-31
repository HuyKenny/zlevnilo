/**
 * Articles at /rady/ (24. 12. 2026): practical buying advice written by hand, so the site has pages worth linking to and
 * text that leads to categories in context. Facts only where they can be checked (Czech law with the paragraph, labels,
 * standards); nothing about a particular shop's terms.
 *
 * Links inside `html` use [[target|anchor]]:
 *   [[kategorie:hodinky|hodinky ve slevě]]  category, brand (znacka:) or shop (obchod:) page, rendered as a link only
 *                                           when the page is indexable, otherwise as plain text
 *   [[rady:jak-poznat-falesnou-slevu|…]]    another article
 *   [[/hlidani/|…]]                          any other page of this site
 */
export interface Rada {
  slug: string;
  title: string; // <title> and h1
  description: string;
  perex: string;
  published: string; // ISO date
  updated?: string;
  photo: { alt: string; by: string; url: string };
  /** Live deals shown in the article (category slug) and the categories whose pages link back to it. */
  cat?: string;
  forCategories: string[];
  sections: { h: string; html: string }[];
  related: string[];
}

export const RADY: Rada[] = [
  {
    slug: 'jak-poznat-falesnou-slevu',
    title: 'Jak poznat falešnou slevu: přeškrtnutá cena, 30 dní a srovnání s jinými obchody',
    description: 'Co musí obchod uvést u slevy, proč přeškrtnutá cena často nic neznamená a jak si během minuty ověřit, jestli je akce opravdu výhodná.',
    perex: 'Sleva „−50 %“ říká jen to, o kolik je cena nižší než číslo, které si obchod vybral. Jestli je to dobrá koupě, poznáte až ve srovnání s tím, za kolik se zboží prodávalo dřív a za kolik se prodává jinde.',
    published: '2026-12-24',
    photo: { alt: 'Červené cenovky s nápisem Sale na tmavém podkladu', by: 'Tamanna Rumee', url: 'https://www.pexels.com/photo/a-red-tag-sale-7986985/' },
    forCategories: [],
    sections: [
      {
        h: 'Co musí obchod u slevy uvést',
        html: `<p>Od 6. ledna 2023 platí v zákoně o ochraně spotřebitele pravidlo, kterému se říká omnibus (§ 12a zákona č. 634/1992 Sb.). Když obchod oznamuje slevu, musí jako předchozí cenu uvést <b>nejnižší cenu, za kterou zboží prodával v posledních 30 dnech</b> před slevou. Z ní se pak počítá procento slevy.</p>
<p>Pravidlo má výjimky. Neplatí pro rychle se kazící potraviny a u postupně se zvyšující slevy (třeba 10 %, pak 20 %) se počítá od ceny před první fází. Jiná srovnání, třeba s doporučenou cenou výrobce nebo s cenou jinde, obchod uvést smí, nesmějí ale klamat.</p>`,
      },
      {
        h: 'Kde se falešné slevy schovávají',
        html: `<ul>
<li><b>Doporučená cena místo předchozí.</b> „Běžná cena 3 999 Kč“ nebo „MOC“ je cena, kterou určil výrobce. Za ni se zboží často nikde neprodává, takže sleva z ní vypadá větší, než je.</li>
<li><b>Krátké zdražení před akcí.</b> Pravidlo 30 dní tomu brání jen částečně: obchod, který zboží prodával měsíc dráž, pak může oprávněně ukázat slevu z vyšší ceny. Proto se vyplatí znát cenu za delší dobu.</li>
<li><b>Jiná varianta.</b> Zlevněný je model s menší pamětí, loňská generace nebo jiná barva. U elektroniky čtěte přesné označení včetně koncovky.</li>
<li><b>Sleva jen s podmínkou.</b> Cena platí s věrnostní kartou, při nákupu dvou kusů nebo jen v aplikaci. Na akci to nemusí být poznat, dokud nejste v košíku.</li>
<li><b>Doprava.</b> Levné zboží s drahou dopravou může vyjít hůř než dražší nabídka s dopravou zdarma.</li>
</ul>`,
      },
      {
        h: 'Jak to ověřit za minutu',
        html: `<ol>
<li>Zkopírujte přesný název modelu (ne jen „sluchátka Sony“) a podívejte se, za kolik ho prodávají jiné obchody.</li>
<li>Porovnávejte cenu i s dopravou a se stejným stavem zboží. Rozbalené nebo repasované kusy mají jinou cenu i kratší reklamační lhůtu. Když cena nesedí ani proti použitým kusům, přečtěte si o [[rady:podvody-na-bazaru|podvodech na bazaru]].</li>
<li>Když máte čas, nastavte si [[/hlidani/|hlídání ceny]] a počkejte, jestli cena ještě klesne. U většiny zboží se akce opakují.</li>
</ol>`,
      },
      {
        h: 'Jak to děláme na Zlevnilo.cz',
        html: `<p>U každé akce píšeme, s čím ji srovnáváme, a tři druhy srovnání nemícháme. <b>Přeškrtnutá cena</b> je údaj obchodu. <b>„Jinde X Kč“</b> je další nejlevnější nabídka stejného zboží (stejný EAN a balení) v jiném obchodě. <b>„Obvykle X Kč“</b> je průměr ceny téhož obchodu z našich denních kontrol. Štítek „nejnižší cena za N dní“ dáváme jen podle vlastní historie cen.</p>
<p>Import akci sám přidá, jen když je cena aspoň o 15 % pod další nabídkou nebo o 20 % pod obvyklou cenou. Podrobnosti najdete v textu [[/jak-to-funguje/|jak porovnáváme ceny]], přehled všech platných akcí je na stránce [[/vse/|všechny akce]].</p>`,
      },
    ],
    related: ['hlidani-ceny-jak-funguje', 'povanocni-vyprodeje-2026', 'vraceni-a-reklamace-zbozi-ze-slevy'],
  },
  {
    slug: 'povanocni-vyprodeje-2026',
    title: 'Povánoční výprodeje 2026: co zlevňuje, kdy nakupovat a jak vrátit dárky',
    description: 'Kdy začínají povánoční výprodeje, které zboží v lednu zlevňuje nejvíc a co dělat s dárkem, který nesedí. Praktický přehled bez reklamních řečí.',
    perex: 'Po Vánocích obchody uvolňují sklady: zimní oblečení, dárkové sady a loňské modely elektroniky jdou dolů. Neplatí to ale pro všechno a část „výprodejů“ jsou jen nové štítky na staré ceny.',
    published: '2026-12-24',
    photo: { alt: 'Barevné nákupní tašky a cenovky Sale', by: 'Tamanna Rumee', url: 'https://www.pexels.com/photo/red-tags-with-colorful-paper-bags-7987752/' },
    cat: 'moda',
    forCategories: [],
    sections: [
      {
        h: 'Kdy výprodeje začínají',
        html: `<p>E-shopy spouštějí povánoční slevy často už 25. nebo 26. prosince, kamenné obchody hlavně po 27. prosinci. Nejvíc zboží zlevňuje v první polovině ledna, kdy se obchody zbavují sezónních zásob před jarní kolekcí. Ke konci ledna bývají slevy na oblečení největší, ale vybírá se už ze zbytků velikostí.</p>`,
      },
      {
        h: 'Co v lednu zlevňuje nejvíc',
        html: `<ul>
<li><b>Zimní oblečení a obuv.</b> Bundy, kabáty a zimní boty jsou typicky nejvíc zlevněné zboží ledna. Aktuální nabídku najdete v kategoriích [[kategorie:moda|móda v akci]] a [[kategorie:obuv|obuv ve slevě]].</li>
<li><b>Dárkové sady.</b> Kosmetické a parfémové sady s vánočním balením obchody po svátcích doprodávají. U parfémů se vyplatí přečíst [[rady:parfemy-ve-sleve-tester-a-padelky|na co si dát pozor u parfémů ve slevě]].</li>
<li><b>Hračky a společenské hry.</b> Část zásob, která se před Vánoci neprodala, jde v lednu levněji: [[kategorie:hracky|hračky v akci]].</li>
<li><b>Elektronika z loňské řady.</b> Velké slevy na novinky nečekejte, ale starší modely zlevňují, jakmile výrobci ohlásí nové. Víc v článku [[rady:kdy-nakupovat-elektroniku-levne|kdy nakupovat elektroniku levně]].</li>
</ul>
<p>Všechny akce, které obchody samy označují jako výprodej, máme pohromadě na stránce [[/vyprodej/|povánoční výprodeje]].</p>`,
      },
      {
        h: 'Vrácení dárků: kdo může a do kdy',
        html: `<p>Zboží koupené na internetu může kupující vrátit do 14 dnů od převzetí bez udání důvodu (§ 1829 občanského zákoníku). Lhůta běží od chvíle, kdy jste balík převzali, ne od Štědrého dne. Na dárek koupený v listopadu proto zákonná lhůta často už neplatí.</p>
<p>Mnoho obchodů před Vánoci lhůtu dobrovolně prodlužuje, obvykle do poloviny ledna. Podmínky jsou v obchodních podmínkách a platí jen tak, jak je obchod napsal. Vrátit dárek může ten, kdo ho kupoval: obdarovaný potřebuje doklad o koupi nebo pomoc kupujícího. V kamenném obchodě zákonné právo na vrácení není, záleží na dobré vůli prodejny.</p>
<p>Podrobně o lhůtách a výjimkách píšeme v článku [[rady:vraceni-a-reklamace-zbozi-ze-slevy|vrácení a reklamace zboží ze slevy]].</p>`,
      },
      {
        h: 'Jak v lednu nenaletět',
        html: `<p>Obchody musí u slevy uvádět nejnižší cenu za posledních 30 dní. Před Vánoci ale ceny často rostou, takže „sleva“ v lednu může být jen návrat na listopadovou cenu. Než koupíte, porovnejte cenu s jinými obchody a ne jen s přeškrtnutým číslem. Postup popisujeme v článku [[rady:jak-poznat-falesnou-slevu|jak poznat falešnou slevu]].</p>`,
      },
    ],
    related: ['jak-poznat-falesnou-slevu', 'vraceni-a-reklamace-zbozi-ze-slevy', 'hlidani-ceny-jak-funguje'],
  },
  {
    slug: 'vraceni-a-reklamace-zbozi-ze-slevy',
    title: 'Vrácení a reklamace zboží ze slevy: 14 dní, 24 měsíců a výjimky',
    description: 'Platí pro zlevněné zboží stejná práva jako pro zboží za plnou cenu? Odstoupení do 14 dnů, reklamace 24 měsíců, rozbalené kusy a výjimky srozumitelně.',
    perex: 'Sleva vaše práva nezkracuje. Zboží z akce můžete vrátit i reklamovat stejně jako zboží za plnou cenu. Výjimky jsou dvě: vada, kvůli které bylo zboží zlevněné, a zboží použité nebo rozbalené.',
    published: '2026-12-24',
    photo: { alt: 'Předávání kartonových krabic s balíky', by: 'Polina Tankilevitch', url: 'https://www.pexels.com/photo/a-person-in-black-and-gray-jacket-handing-over-boxes-to-a-person-4440774/' },
    cat: 'elektronika',
    forCategories: [],
    sections: [
      {
        h: 'Odstoupení od smlouvy do 14 dnů',
        html: `<p>Když nakoupíte na internetu nebo po telefonu jako spotřebitel, můžete od smlouvy odstoupit do 14 dnů od převzetí zboží bez udání důvodu (§ 1829 občanského zákoníku). Stačí obchodu oznámit, že odstupujete, a zboží poslat zpět. Obchod musí vrátit peníze do 14 dnů od odstoupení, může je ale zadržet, dokud mu zboží nepřijde.</p>
<p>Poštovné za vrácení platíte vy, pokud vás o tom obchod předem informoval. Původní dopravu k vám musí vrátit v ceně nejlevnějšího způsobu, který nabízel. Na zboží koupené v kamenné prodejně se 14denní lhůta nevztahuje.</p>`,
      },
      {
        h: 'Kdy zboží vrátit nejde',
        html: `<p>Zákon vyjmenovává zboží, u kterého odstoupit nelze (§ 1837 občanského zákoníku). Pro nákupy ve slevách jsou důležité hlavně tyto případy:</p>
<ul>
<li>zboží upravené podle vašeho přání (gravírování, rozměr na míru),</li>
<li>zapečetěné zboží, které z hygienických důvodů nejde vrátit, pokud jste pečeť porušili (kosmetika, parfémy, zubní kartáčky),</li>
<li>zapečetěné nahrávky a software, pokud jste obal otevřeli,</li>
<li>rychle se kazící zboží.</li>
</ul>
<p>Vyzkoušet zboží smíte tak, jak byste to udělali v obchodě. Když ho používáte víc, obchod může strhnout náhradu za snížení hodnoty.</p>`,
      },
      {
        h: 'Reklamace: 24 měsíců i ve slevě',
        html: `<p>Na vady nového zboží máte 24 měsíců od převzetí (§ 2165 občanského zákoníku), ať jste koupili za plnou cenu, nebo v akci. Když se vada ukáže během prvního roku, má se za to, že zboží bylo vadné už při převzetí, a obchod musí prokázat opak. Reklamaci musí vyřídit do 30 dnů (§ 19 zákona o ochraně spotřebitele).</p>
<p>Výjimka platí pro vadu, kvůli které bylo zboží zlevněné. Když vám obchod řekne, že má televize škrábanec, a proto ji prodává levněji, škrábanec reklamovat nemůžete. Jiné vady ano.</p>`,
      },
      {
        h: 'Rozbalené, použité a repasované zboží',
        html: `<p>U použitého zboží může obchod zkrátit reklamační lhůtu na 12 měsíců, musí to ale uvést. Rozbalené zboží vrácené jiným zákazníkem bývá prodávané jako použité, proto se u akcí „rozbaleno“ vyplatí podívat, jakou lhůtu obchod dává. Na odstoupení do 14 dnů to vliv nemá, to platí i pro použité zboží koupené online.</p>
<p>Platné akce na elektroniku včetně rozbalených kusů najdete v kategorii [[kategorie:elektronika|elektronika v akci]], přehled všech kategorií na stránce [[/kategorie/|kategorie slev]].</p>
<p>Kupujete mimo EU? Kolik si připlatíte a jak se zboží vrací, ukazuje článek [[rady:temu-clo-a-poplatky|Temu, clo a poplatky]].</p>`,
      },
    ],
    related: ['povanocni-vyprodeje-2026', 'jak-poznat-falesnou-slevu', 'kdy-nakupovat-elektroniku-levne'],
  },
  {
    slug: 'kdy-nakupovat-elektroniku-levne',
    title: 'Kdy nakupovat elektroniku nejlevněji: sezóny, nové generace a varianty',
    description: 'Kdy zlevňují telefony, notebooky, sluchátka a grafické karty, proč se vyplatí loňský model a na co si dát pozor u variant se stejným názvem.',
    perex: 'Elektronika nezlevňuje rovnoměrně. Největší slevy přicházejí ve třech chvílích: kolem Black Friday, po Vánocích a když výrobce uvede novou generaci. Mezi tím se ceny mění jen málo.',
    published: '2026-12-24',
    photo: { alt: 'Notebook a sluchátka na mramorovém stole', by: 'Polina Tankilevitch', url: 'https://www.pexels.com/photo/black-headphones-on-macbook-pro-laptop-4523027/' },
    cat: 'elektronika',
    forCategories: ['elektronika', 'sluchatka', 'graficke-karty', 'prislusenstvi-k-telefonum'],
    sections: [
      {
        h: 'Tři období, kdy elektronika zlevňuje',
        html: `<ul>
<li><b>Listopad (Black Friday).</b> Nejširší nabídka slev v roce, ale také nejvíc umělých slev z doporučených cen. Ceny se vyplatí sledovat už od října.</li>
<li><b>Leden.</b> Obchody doprodávají vánoční zásoby a loňské modely. Slevy bývají menší než v listopadu, zato méně nafouknuté.</li>
<li><b>Uvedení nové generace.</b> Když přijde nový model, předchozí zlevní nebo zmizí z nabídky. Telefony se obvykle obměňují jednou ročně, grafické karty a procesory zhruba po dvou letech.</li>
</ul>`,
      },
      {
        h: 'Loňský model jako nejlepší koupě',
        html: `<p>Rozdíly mezi generacemi bývají u telefonů, sluchátek a notebooků malé, cenový rozdíl ale velký. Předchozí model koupený v době, kdy přichází nový, je často nejlepší poměr ceny a výkonu. Pozor jen na podporu: u telefonů zjistěte, jak dlouho bude výrobce vydávat aktualizace systému.</p>
<p>U grafických karet srovnávejte stejný čip i stejnou velikost paměti. Karty se stejným jménem se prodávají s různou pamětí a rozdíl ve hrách je znát. Aktuální nabídky: [[kategorie:graficke-karty|grafické karty ve slevě]].</p>`,
      },
      {
        h: 'Stejný název, jiné zboží',
        html: `<p>Nejčastější past u slev na elektroniku je varianta. Telefon s 128 GB místo 256 GB, sluchátka bez aktivního potlačení hluku nebo notebook s jiným procesorem se mohou jmenovat skoro stejně. Porovnávejte celé označení modelu, ideálně EAN kód, a ne jen fotku.</p>
<p>U zboží pro jiný trh zkontrolujte českou klávesnici, nabíječku s evropskou zástrčkou a servis v ČR. Práva na reklamaci máte vůči prodejci vždy, ať jde o jakýkoli dovoz.</p>`,
      },
      {
        h: 'Co sledovat právě teď',
        html: `<p>Platné akce na elektroniku máme rozdělené na [[kategorie:elektronika|elektroniku v akci]], [[kategorie:sluchatka|sluchátka ve slevě]] a [[kategorie:prislusenstvi-k-telefonum|příslušenství k telefonům]]. Když na konkrétní model chcete počkat, nastavte si [[/hlidani/|hlídání ceny]], ozveme se, až se objeví akce. Studenti ať předtím zkontrolují i [[rady:isic-slevy|slevy s průkazem ISIC]].</p>
<p>Na televize, telefony a spotřebiče bývá navíc peněžní bonus od výrobce. Jak ho získat, vysvětluje článek [[rady:cashback-jak-funguje|cashback]].</p>`,
      },
    ],
    related: ['jak-poznat-falesnou-slevu', 'hlidani-ceny-jak-funguje', 'vraceni-a-reklamace-zbozi-ze-slevy'],
  },
  {
    slug: 'hodinky-ve-sleve-na-co-si-dat-pozor',
    title: 'Hodinky ve slevě: originál, šedý dovoz, vodotěsnost a záruka',
    description: 'Na co si dát pozor, když kupujete hodinky v akci: jak poznat originál, co znamená šedý dovoz, jak číst vodotěsnost a co platí pro záruku.',
    perex: 'U hodinek je rozdíl mezi dobrou akcí a špatnou koupí často v detailu: v referenčním čísle, v tom, kdo hodinky dovezl, nebo v údaji o vodotěsnosti, který znamená něco jiného, než se zdá.',
    published: '2026-12-24',
    photo: { alt: 'Ocelové náramkové hodinky na zápěstí', by: 'Kurchakto', url: 'https://www.pexels.com/photo/a-person-wearing-a-wristwatch-9713527/' },
    cat: 'hodinky',
    forCategories: ['hodinky'],
    sections: [
      {
        h: 'Porovnávejte referenční číslo, ne fotku',
        html: `<p>Každý model hodinek má referenční číslo výrobce (u Tissotu třeba začíná písmenem T, u Citizenu kombinací písmen a čísel). Stejně vypadající hodinky se liší strojkem, sklem nebo řemínkem a rozdíl v ceně bývá velký. Než akci srovnáte s jinou nabídkou, ověřte, že jde o stejné číslo.</p>
<p>Hodinky, které teď v akci máme, najdete v kategorii [[kategorie:hodinky|hodinky ve slevě]]. Ze značek se často objevují [[znacka:tissot|Tissot]], [[znacka:citizen|Citizen]] nebo [[znacka:garmin|Garmin]].</p>`,
      },
      {
        h: 'Šedý dovoz a záruka',
        html: `<p>Šedý dovoz znamená, že hodinky do Česka nepřivezl oficiální distributor, ale prodejce je koupil jinde v zahraničí. Hodinky jsou originální, jen nemusí mít mezinárodní záruku výrobce nebo platný záruční list pro EU.</p>
<p>Zákonných 24 měsíců na reklamaci (§ 2165 občanského zákoníku) máte vůči prodejci vždy, i u šedého dovozu. Rozdíl je v tom, kdo opravu zajistí: u oficiálního dovozu autorizovaný servis, u šedého prodejce sám nebo přes vlastní servis. Při nákupu luxusnějších hodinek se zeptejte, jak reklamace probíhá.</p>`,
      },
      {
        h: 'Vodotěsnost: co znamenají metry',
        html: `<p>Údaj v metrech nebo barech (3 ATM, 5 ATM, 10 ATM) neznamená hloubku, do které můžete s hodinkami jít. Je to tlak při zkoušce v laboratoři. V praxi platí zhruba:</p>
<ul>
<li><b>30 m / 3 ATM:</b> odolají kapkám a umývání rukou, ne sprše.</li>
<li><b>50 m / 5 ATM:</b> sprcha a krátké plavání.</li>
<li><b>100 m / 10 ATM:</b> plavání a šnorchlování.</li>
<li><b>Označení „Diver's“ podle normy ISO 6425:</b> potápění s přístrojem.</li>
</ul>`,
      },
      {
        h: 'Jak poznat podezřelou nabídku',
        html: `<p>Cena výrazně pod nabídkami jiných obchodů, chybějící referenční číslo v popisu, fotky z katalogu výrobce bez vlastního kusu a prodejce bez české adresy jsou varovné signály. U dražších hodinek se vyplatí koupit od prodejce, který uvádí, odkud hodinky pocházejí, a vydá doklad se sériovým číslem.</p>
<p>Ceny dražších modelů se během roku moc nemění, nejvíc zlevňují kolem Black Friday a po Vánocích. Když na konkrétní model chcete počkat, nastavte si [[/hlidani/|hlídání ceny]].</p>`,
      },
    ],
    related: ['jak-poznat-falesnou-slevu', 'vraceni-a-reklamace-zbozi-ze-slevy', 'hlidani-ceny-jak-funguje'],
  },
  {
    slug: 'pneumatiky-ve-sleve-dot-a-stari',
    title: 'Pneumatiky ve slevě: DOT, stáří, štítek EU a kdy nakupovat',
    description: 'Jak z kódu DOT poznat stáří pneumatiky, co ukazuje štítek EU, jaká je zákonná hloubka dezénu a kdy jsou pneumatiky nejlevnější.',
    perex: 'U pneumatik ve slevě se vyplatí zkontrolovat dvě věci: kdy byla pneumatika vyrobena a co o ní říká štítek EU. Obojí najdete za minutu, když víte, kam se podívat.',
    published: '2026-12-24',
    photo: { alt: 'Naskládané pneumatiky s různými vzorky dezénu', by: 'wal_ 172619', url: 'https://www.pexels.com/photo/stacked-vehicle-tires-in-black-and-white-37002235/' },
    cat: 'pneumatiky',
    forCategories: ['pneumatiky', 'auto-moto'],
    sections: [
      {
        h: 'Jak přečíst DOT kód',
        html: `<p>Na boku pneumatiky je za písmeny DOT řada znaků. Poslední čtyři číslice jsou týden a rok výroby: <b>2324</b> znamená 23. týden roku 2024. Pneumatika stárne i ve skladu, i když pomaleji než na autě.</p>
<p>Zákonná hranice, kdy nová pneumatika přestává být nová, neexistuje. Výrobci i prodejci obvykle počítají s tím, že správně skladovaná pneumatika do pěti let od výroby se prodává jako nová. Když je akce výrazně levnější než jinde, zeptejte se na DOT, ať víte, z jakého roku pneumatiky jsou.</p>`,
      },
      {
        h: 'Štítek EU: tři údaje, které stojí za pozornost',
        html: `<p>Od května 2021 má každá nová pneumatika pro osobní auta štítek podle nařízení (EU) 2020/740. Ukazuje:</p>
<ul>
<li><b>valivý odpor</b> (třída A až E): vliv na spotřebu, A je nejlepší,</li>
<li><b>přilnavost na mokru</b> (A až E): brzdná dráha na mokré silnici, rozdíl mezi A a E je u brzdění z 80 km/h několik délek auta,</li>
<li><b>hluk</b> v decibelech a třídě A až C.</li>
</ul>
<p>Zimní pneumatiky mají navíc symbol vločky v horách (3PMSF), který znamená, že prošly zkouškou na sněhu. Samotné označení M+S ji neprokazuje.</p>`,
      },
      {
        h: 'Zimní pneumatiky a hloubka dezénu',
        html: `<p>Zimní pneumatiky musí mít osobní auto od 1. listopadu do 31. března, když je na silnici sníh, led nebo námraza nebo se dají s ohledem na počasí čekat, a vždy na silnicích se značkou „Zimní výbava“. Minimální hloubka dezénu zimní pneumatiky je u osobních aut 4 mm, u letní 1,6 mm. Nová pneumatika má obvykle 7 až 9 mm.</p>`,
      },
      {
        h: 'Kdy jsou pneumatiky nejlevnější',
        html: `<p>Zimní pneumatiky bývají nejdražší v říjnu a listopadu, kdy je kupuje každý. Levnější jsou na jaře a v létě, kdy obchody doprodávají sezónní zásoby. U letních je to obráceně. Zlevněné pneumatiky, které právě máme, najdete v kategorii [[kategorie:pneumatiky|pneumatiky ve slevě]], ostatní zboží pro auto v kategorii [[kategorie:auto-moto|auto-moto v akci]].</p>`,
      },
    ],
    related: ['jak-poznat-falesnou-slevu', 'hlidani-ceny-jak-funguje', 'vraceni-a-reklamace-zbozi-ze-slevy'],
  },
  {
    slug: 'parfemy-ve-sleve-tester-a-padelky',
    title: 'Parfémy ve slevě: tester, EDP nebo EDT a jak poznat padělek',
    description: 'Co je parfémový tester, jaký je rozdíl mezi EDP a EDT, kdy se rozbalený parfém nedá vrátit a podle čeho poznat padělek.',
    perex: 'Parfémy patří mezi nejčastěji zlevňované zboží a zároveň mezi nejčastěji padělané. Než koupíte, vyplatí se vědět, co přesně kupujete a od koho.',
    published: '2026-12-24',
    photo: { alt: 'Skleněný flakon parfému na tmavém podkladu', by: 'Kỳ Vĩ Lê Nguyễn', url: 'https://www.pexels.com/photo/a-bottle-of-perfume-on-a-black-background-16239693/' },
    cat: 'parfemy',
    forCategories: ['parfemy', 'krasa-zdravi'],
    sections: [
      {
        h: 'EDP, EDT, EDC: proč se stejná vůně liší cenou',
        html: `<p>Označení říká, kolik vonných látek parfém obsahuje. Přesné hranice si každý výrobce určuje sám, obvyklé rozpětí je:</p>
<ul>
<li><b>parfum / extrait:</b> zhruba 20–30 %, nejdéle vydrží, nejdražší,</li>
<li><b>eau de parfum (EDP):</b> asi 15–20 %,</li>
<li><b>eau de toilette (EDT):</b> asi 5–15 %,</li>
<li><b>eau de cologne (EDC):</b> asi 2–5 %.</li>
</ul>
<p>Akce na EDT nejde srovnávat s cenou EDP stejné vůně. Srovnávejte i objem: 30 ml a 100 ml mají velmi rozdílnou cenu za mililitr.</p>`,
      },
      {
        h: 'Tester: stejná vůně, jiné balení',
        html: `<p>Tester je flakon, který výrobce určil k vyzkoušení v obchodě. Obsahuje stejnou vůni, často ale nemá víčko ani dárkovou krabičku a bývá označený „tester“ nebo „not for sale“. Pro vlastní použití je to levnější cesta ke stejné vůni, jako dárek se nehodí. U testerů si ověřte, jestli je obchod přijímá zpět a jak řeší reklamaci.</p>`,
      },
      {
        h: 'Vrácení rozbaleného parfému',
        html: `<p>Zboží koupené online můžete do 14 dnů vrátit. Výjimkou je zapečetěné zboží, které z hygienických důvodů nejde vrátit, pokud jste pečeť porušili (§ 1837 občanského zákoníku). U parfémů to obchody uplatňují běžně: když strhnete fólii, vrátit ho nemusíte moct. Nejdřív si proto vůni vyzkoušejte na vzorku nebo v kamenné prodejně.</p>`,
      },
      {
        h: 'Jak poznat padělek',
        html: `<ul>
<li><b>Cena hluboko pod ostatními.</b> Sleva 30 % je u parfémů běžná, 80 % u nové vůně známé značky ne.</li>
<li><b>Šarže.</b> Kód šarže (batch code) na dně flakonu a na krabičce se má shodovat.</li>
<li><b>Balení.</b> Křivý potisk, překlepy, fólie nalepená lepidlem, levně působící víčko.</li>
<li><b>Prodejce.</b> Obchod bez české adresy a IČO, prodej jen přes sociální sítě nebo inzerát.</li>
</ul>
<p>Parfémy, které teď v akci máme, najdete v kategorii [[kategorie:parfemy|parfémy ve slevě]], další kosmetiku v kategorii [[kategorie:krasa-zdravi|krása a zdraví]].</p>`,
      },
    ],
    related: ['povanocni-vyprodeje-2026', 'vraceni-a-reklamace-zbozi-ze-slevy', 'jak-poznat-falesnou-slevu'],
  },
  {
    slug: 'hlidani-ceny-jak-funguje',
    title: 'Hlídání ceny: jak počkat na slevu a kdy se čekání nevyplatí',
    description: 'Jak si na Zlevnilo.cz nastavit hlídání konkrétního zboží, jak volit slova, cenu a minimální slevu, a u kterého zboží se čekání na akci vyplatí.',
    perex: 'Když nespěcháte, je čekání na akci nejjednodušší způsob, jak ušetřit. Hlídání za vás sleduje nové akce a ukáže je, jakmile se objeví.',
    published: '2026-12-24',
    photo: { alt: 'Telefon, platební karta a papírová taška na zeleném podkladu', by: 'Nataliya Vaitkevich', url: 'https://www.pexels.com/photo/smartphone-on-green-background-6214362/' },
    forCategories: [],
    sections: [
      {
        h: 'Jak hlídání nastavit',
        html: `<p>Na stránce [[/hlidani/|hlídání slev]] napíšete, co chcete koupit, a můžete přidat kategorii, nejvyšší cenu a minimální slevu v procentech. Hlídání si zapamatuje váš prohlížeč, účet nepotřebujete. Když se objeví akce, která odpovídá, uvidíte ji při další návštěvě v hlavičce webu i na stránce hlídání.</p>`,
      },
      {
        h: 'Jak psát, co hledáte',
        html: `<p>Hlídání hledá akce, jejichž název obsahuje všechna slova, která napíšete. Diakritika ani velká písmena nevadí.</p>
<ul>
<li><b>Méně slov, víc výsledků:</b> „airpods pro“ najde víc než „Apple AirPods Pro 2. generace s pouzdrem USB-C“.</li>
<li><b>Model místo popisu:</b> u elektroniky napište označení modelu, u hodinek referenční číslo nebo řadu.</li>
<li><b>Cena jako filtr:</b> nejvyšší cena odfiltruje dražší varianty se stejným názvem.</li>
<li><b>Minimální sleva:</b> 20 % a víc vyřadí běžné kolísání ceny.</li>
</ul>`,
      },
      {
        h: 'U čeho se čekání vyplatí',
        html: `<p>Vyplatí se u zboží, které se prodává dlouho a zlevňuje opakovaně: elektronika, hračky a stavebnice, sportovní vybavení, parfémy nebo spotřebiče. Akce se u nich vracejí několikrát do roka a rozdíl proti běžné ceně bývá desítky procent. Kdy přesně, píšeme v článku [[rady:kdy-nakupovat-elektroniku-levne|kdy nakupovat elektroniku levně]].</p>
<p>Nevyplatí se u zboží, které rychle mizí z nabídky (limitované edice, poslední kusy oblečení ve vaší velikosti), a když zboží potřebujete hned. Tam je lepší koupit a mít jistotu, že můžete do 14 dnů vrátit, viz [[rady:vraceni-a-reklamace-zbozi-ze-slevy|vrácení a reklamace]].</p>`,
      },
      {
        h: 'Kde se dívat mezitím',
        html: `<p>Akce, které komunita hodnotí nejlépe, jsou na stránce [[/nejzhavejsi/|nejžhavější akce]], všechny platné akce na stránce [[/vse/|všechny akce]]. Akci, kterou chcete sledovat, si můžete uložit záložkou a najdete ji na stránce hlídání.</p>`,
      },
    ],
    related: ['jak-poznat-falesnou-slevu', 'kdy-nakupovat-elektroniku-levne', 'povanocni-vyprodeje-2026'],
  },
  {
    slug: 'podvody-na-bazaru',
    title: 'Podvody na bazaru: jak poznat falešného kupujícího i prodejce',
    description: 'Kupující posílá kurýra a chce číslo karty? Jak fungují podvody na Bazoši, Sbazaru, Vintedu a Marketplace, jak je poznat a co dělat, když jste kartu zadali.',
    perex: 'Peníze za prodanou věc dostanete na číslo účtu. Nikdo k tomu nepotřebuje číslo vaší karty, její platnost ani kód ze zadní strany. Kdo je chce, chce vaše peníze. Tahle jedna věta odhalí většinu podvodů na bazarech.',
    published: '2026-12-28',
    photo: { alt: 'Žena sedí v kavárně s telefonem a platební kartou v ruce', by: 'Vitaly Gariev', url: 'https://www.pexels.com/photo/woman-shopping-online-with-credit-card-and-phone-36715577/' },
    forCategories: [],
    sections: [
      {
        h: 'Falešný kupující s kurýrem',
        html: `<p>Nejčastější podvod míří na ty, kdo prodávají. Probíhá skoro pokaždé stejně:</p>
<ol>
<li>Krátce po vložení inzerátu napíše zájemce, obvykle přes WhatsApp nebo Messenger. Na stav věci se moc neptá a cenu nesmlouvá.</li>
<li>Vyzvednout si ji nemůže. Je v cizině nebo nakupuje pro příbuzné, a tak pošle kurýra.</li>
<li>Přijde odkaz na stránku, která vypadá jako web dopravce nebo bazaru. Prý tam potvrdíte přijetí peněz.</li>
<li>Stránka chce číslo karty, platnost a kód CVC. Někdy i přihlášení do banky nebo kód z SMS.</li>
<li>Podvodník kartou zaplatí, nebo si ji přidá do svého telefonu. Kód z SMS, který jste opsali, tu platbu potvrdil.</li>
</ol>
<p>Cena zboží nerozhoduje. Advokátní kancelář <a href="https://dostupnyadvokat.cz/blog/podvody-na-internetovych-bazarech" rel="nofollow noopener">Dostupný advokát</a> popisuje případ stolku za 50 Kč, u kterého byl „kupující“ ochotný dát 600 Kč za kurýra. O stolek mu nešlo.</p>`,
      },
      {
        h: 'Falešný prodejce',
        html: `<p>Druhá strana je starší a jednodušší. Lákavá cena, platba předem a pak ticho. <a href="https://www.kb.cz/cs/podpora/bezpecnost/typy-utoku/triky-u-bazaroveho-zbozi" rel="nofollow noopener">Komerční banka</a> uvádí jako varovné znaky příliš nízkou cenu, zálohu nebo celou částku předem, zboží údajně v zahraničí a text lámanou češtinou.</p>
<p>Než pošlete peníze, udělejte tři věci:</p>
<ul>
<li><b>Prověřte fotku.</b> Nahrajte ji do vyhledávání podle obrázku. Když je stejná na zahraničním webu, prodejce věc nemá.</li>
<li><b>Vyžádejte si vlastní snímek.</b> Třeba věc vedle papírku s dnešním datem. Kdo ji má doma, zvládne to za minutu.</li>
<li><b>Hledejte telefon a číslo účtu.</b> Zadejte je do vyhledávače v uvozovkách. Podvedení lidé je zveřejňují.</li>
</ul>`,
      },
      {
        h: 'Přeplatek, falešné potvrzení a další varianty',
        html: `<ul>
<li><b>Přeplatek.</b> Kupující pošle potvrzení o vyšší částce a chce rozdíl zpátky. Žádné peníze nedorazily, potvrzení je obrázek.</li>
<li><b>Snímek platby.</b> „Už jsem to poslal, tady máte důkaz.“ Důkazem je jen částka na vašem účtu.</li>
<li><b>Dobírka.</b> Za balík zaplatíte dřív, než ho otevřete. Uvnitř může být cokoli. Oproti platbě předem ale aspoň víte, že balík existuje.</li>
<li><b>„Bezpečná platba“ mimo bazar.</b> Některé bazary mají vlastní platbu s ochranou. Platí jen tehdy, když ji spustíte v jejich aplikaci. Odkaz ve zprávě k ní nikdy nevede.</li>
</ul>`,
      },
      {
        h: 'Jak prodat a koupit bezpečně',
        html: `<p><b>Když prodáváte:</b> pište si jen přes chat bazaru, dejte kupujícímu číslo účtu a zboží odešlete, až peníze uvidíte ve svém bankovnictví. Dopravce objednejte sami. Při osobním předání použijte hotovost nebo okamžitou platbu, kterou si na místě zkontrolujete.</p>
<p><b>Když kupujete:</b> dražší věci přebírejte osobně a vyzkoušejte je. U telefonu ověřte, že je odhlášený z účtu původního majitele. Na odlehlé místo nechoďte, stačí kavárna nebo nákupní centrum.</p>
<p>Počítejte i s tím, že od soukromé osoby nemáte čtrnáctidenní lhůtu na vrácení. Ta platí při nákupu na dálku od podnikatele, jak vysvětlujeme v článku [[rady:vraceni-a-reklamace-zbozi-ze-slevy|vrácení a reklamace zboží ze slevy]].</p>`,
      },
      {
        h: 'Zadali jste kartu? Postup na prvních deset minut',
        html: `<ol>
<li><b>Zablokujte kartu</b> v mobilní aplikaci banky. Jde to hned, nečekejte na operátora.</li>
<li><b>Zavolejte do banky</b> na číslo z karty nebo z jejího webu, ne na číslo ze zprávy. Řekněte, co přesně jste zadali. Když šlo i o přihlášení do bankovnictví, nechte zablokovat také to.</li>
<li><b>Projděte platby a limity.</b> Zeptejte se na reklamaci plateb, které jste neudělali.</li>
<li><b>Uložte důkazy:</b> inzerát, celou konverzaci, adresu stránky, číslo telefonu a účtu. Podvodníci profil rychle mažou.</li>
<li><b>Podejte trestní oznámení</b> na kterékoli služebně, i kvůli malé částce. Stejný účet mohl okrást víc lidí.</li>
</ol>
<p>Pozor na pokračování. Za pár dní může zavolat „bankéř“ nebo „policista“, že peníze zachrání, když je převedete na bezpečný účet. Žádný takový účet neexistuje. Zavěste a zavolejte do banky sami.</p>`,
      },
      {
        h: 'Kdy se bazar vůbec vyplatí',
        html: `<p>Použitá věc má smysl, když ušetří dost na to, aby vyvážila chybějící záruku. U elektroniky nejdřív zjistěte cenu nového kusu v akci. Rozdíl bývá překvapivě malý, zvlášť u [[kategorie:sluchatka|sluchátek]], [[kategorie:mobilni-telefony|mobilů]] a [[kategorie:notebooky-pocitace|notebooků]] po uvedení nové řady. Kdy ceny padají, popisujeme v článku [[rady:kdy-nakupovat-elektroniku-levne|kdy nakupovat elektroniku levně]].</p>
<p>Podobně podezřelou „slevu“ potkáte i v e-shopech, které existují pár týdnů. Jak ji odhalit, najdete v návodu [[rady:jak-poznat-falesnou-slevu|jak poznat falešnou slevu]].</p>`,
      },
    ],
    related: ['jak-poznat-falesnou-slevu', 'vraceni-a-reklamace-zbozi-ze-slevy', 'kdy-nakupovat-elektroniku-levne'],
  },
  {
    slug: 'isic-slevy',
    title: 'ISIC slevy: kde platí, kolik průkaz stojí a kdy se vyplatí',
    description: 'Přehled slev na ISIC: Tesco 10 %, Samsung až 20 %, vlaky a autobusy za polovinu. Kolik průkaz stojí, jak ho prodloužit a kdy je jiná akce výhodnější.',
    perex: 'Průkaz ISIC stojí při objednání online 400 Kč a platí nejdéle 16 měsíců. Zaplatí se vám rychle, když dojíždíte nebo chodíte na velké nákupy do Tesca. Kvůli jedné slevě na notebook si ho ale nepořizujte dřív, než porovnáte cenu jinde.',
    published: '2026-12-28',
    photo: { alt: 'Tři studenti s taškami jdou přes univerzitní kampus', by: 'George Pak', url: 'https://www.pexels.com/photo/group-of-people-walking-on-a-sidewalk-7972324/' },
    cat: 'elektronika',
    forCategories: [],
    sections: [
      {
        h: 'Kde platí ISIC slevy',
        html: `<p>Partnery a výši slev uvádí oficiální web ISIC. Tady jsou ty, které využije nejvíc lidí (stav k 28. 12. 2026):</p>
<table>
<thead><tr><th>Kde</th><th>Sleva</th><th>Podmínka</th></tr></thead>
<tbody>
<tr><td>Vlaky a autobusy</td><td>50 % ze základního jízdného</td><td>studenti do 26 let, vnitrostátní spoje</td></tr>
<tr><td>Tesco</td><td>10 % na celý nákup</td><td>od 18 let, jednou týdně, kupón v aplikaci Clubcard</td></tr>
<tr><td>Samsung e-shop</td><td>až 20 %</td><td>ověření průkazu na studentském portálu</td></tr>
<tr><td>iWant (Apple)</td><td>až 15 %</td><td>podle produktu</td></tr>
<tr><td>ASUS e-shop</td><td>až 25 %</td><td>vybrané produkty</td></tr>
<tr><td>Datart</td><td>studentské ceny</td><td>registrovaný průkaz a přihlášení</td></tr>
<tr><td>Teta</td><td>30 % na privátní značky</td><td>–</td></tr>
<tr><td>IKEA</td><td>15 % na Druhý život nábytku</td><td>–</td></tr>
<tr><td>Pelikan.cz</td><td>500 Kč na zpáteční letenky</td><td>–</td></tr>
<tr><td>Humanic</td><td>10 % v prodejnách</td><td>–</td></tr>
</tbody>
</table>
<p>Nabídky se během roku mění a některé mají datum konce. Před nákupem si proto otevřete <a href="https://www.isic.cz/slevy" rel="nofollow noopener">aktuální seznam slev na isic.cz</a>.</p>`,
      },
      {
        h: 'KFC, McDonald’s a Alza',
        html: `<p>Na tyhle tři se lidé ptají nejčastěji. KFC a Alzu jmenuje sám ISIC mezi místy, kde se průkaz uplatní. U rychlého občerstvení nejde o procenta z účtu, ale o zvýhodněná menu, která se několikrát do roka obmění. Aktuální nabídku proto hledejte v aplikaci Alive nebo přímo u pokladny. Staré články s konkrétní cenou twisteru neberte vážně.</p>
<p>U Alzy číslo průkazu nepatří do políčka pro slevový kód. Nejdřív ho přidejte ke svému účtu a nechte ověřit, studentské ceny se ukážou potom. Než zaplatíte, srovnejte je s běžnými akcemi na stránce [[obchod:alza|slevy v Alze]].</p>`,
      },
      {
        h: 'Kolik ISIC stojí a jak dlouho platí',
        html: `<table>
<thead><tr><th></th><th>Průkaz ze školy</th><th>Průkaz objednaný online</th></tr></thead>
<tbody>
<tr><td>Cena</td><td>určuje škola, bývá nižší</td><td>400 Kč</td></tr>
<tr><td>Platnost</td><td>až 16 měsíců, od září do prosince dalšího roku</td><td>až 16 měsíců, od září do prosince dalšího roku</td></tr>
<tr><td>Prodloužení</td><td>ano, každý rok</td><td>ne, kupuje se nový</td></tr>
<tr><td>Vstup do školy a menzy</td><td>ano</td><td>ne</td></tr>
</tbody>
</table>
<p>Z toho plyne jednoduchá rada: nejdřív se zeptejte ve škole. Online průkaz kupujte na začátku školního roku. Kdo zaplatí 400 Kč až na jaře, dostane za stejné peníze o půl roku kratší platnost.</p>
<p>ISIC je pro denní studium na střední, vyšší odborné a vysoké škole. Žáci základních škol mají ISIC Scholar, učitelé ITIC a lidé do 26 let bez nároku na ISIC průkaz IYTC. Podrobnosti jsou na <a href="https://www.isic.cz/prukazy/prukaz-isic" rel="nofollow noopener">stránce průkazu</a>.</p>`,
      },
      {
        h: 'Končí vám platnost 31. prosince?',
        html: `<p>Průkazy vydané loni na podzim končí s koncem roku. Školní průkaz prodlouží škola, která ho vydala. Střední školy už jedou digitálně, takže se nová platnost ukáže v aplikaci Alive a žádnou známku nelepíte. Vysoké školy na to přecházejí postupně. Průkaz koupený online prodloužit nejde.</p>`,
      },
      {
        h: 'Poloviční jízdné: na co si dát pozor',
        html: `<p>Sleva 50 % je státem nařízená. Kdo má 6 až 18 let, dostane ji i bez studia. Od 18 do 26 let musíte doložit denní studium a k tomu ISIC slouží. Platí po celý rok včetně prázdnin a u všech vlakových dopravců.</p>
<p>Tři věci překvapí:</p>
<ul>
<li><b>Počítá se ze základního jízdného.</b> ISIC uvádí příklad Praha–Plzeň: základní cena 165 Kč, studentská 83 Kč. Běžná jízdenka přitom stojí kolem 100 Kč, takže reálně ušetříte méně než polovinu.</li>
<li><b>Jen druhá třída.</b> U RegioJetu neplatí v Business, u Leo Expressu v Business a Premium.</li>
<li><b>MHD je zvlášť.</b> Slevu ve městech si určují města a kraje samy.</li>
</ul>`,
      },
      {
        h: 'Kdy je lepší obyčejná sleva',
        html: `<p>„Až 20 %“ znamená, že většina zboží má slevu menší. Studentskou cenu navíc nemusí jít spojit s jinou akcí. U [[kategorie:notebooky-pocitace|notebooků]] a [[kategorie:mobilni-telefony|mobilů]] ji proto porovnejte s cenou stejného modelu jinde.</p>
<p>Příklad: notebook za 20 000 Kč se studentskou slevou 10 % vyjde na 18 000 Kč. Když ho jiný obchod v povánoční akci prodává za 17 500 Kč, ISIC vám nepomohl. Co zlevňuje v lednu, shrnuje přehled [[rady:povanocni-vyprodeje-2026|povánočních výprodejů]], a pokud na nákup nespěcháte, nastavte si [[/hlidani/|hlídání ceny]].</p>
<p>U Tesca je to naopak. Deset procent platí i na zlevněné zboží a na ceny s Clubcard, takže se sčítá. Kupón z aplikace Clubcard jde ale uplatnit jen jednou týdně, proto si ho nechte na velký nákup. Některé zboží má výjimku, seznam je na <a href="https://www.isic.cz/tesco/" rel="nofollow noopener">stránce slevy v Tescu</a>. Kdo takhle za měsíc utratí 1 500 Kč, má průkaz zpátky za necelé tři měsíce.</p>`,
      },
    ],
    related: ['povanocni-vyprodeje-2026', 'kdy-nakupovat-elektroniku-levne', 'jak-poznat-falesnou-slevu'],
  },
  {
    slug: 'temu-clo-a-poplatky',
    title: 'Temu: clo, poplatky, doručení a vrácení zboží v roce 2027',
    description: 'Kolik se na Temu platí clo a manipulační poplatek, kdy je zásilka bez cla, jak funguje platba, doručení a vrácení a kdy je české zboží nakonec levnější.',
    perex: 'Temu bývalo nejlevnější při nákupu spousty drobností najednou. Teď je to naopak. Za každý druh zboží ze země mimo EU se počítá clo 3 eura a poplatek 2 eura, takže levná drobnost může stát dvakrát tolik.',
    published: '2026-12-31',
    photo: { alt: 'Člověk skenuje telefonem štítek na krabici se zásilkou', by: 'Kampus Production', url: 'https://www.pexels.com/photo/person-taking-photo-of-the-qr-code-7289717/' },
    forCategories: [],
    sections: [
      {
        h: 'Kolik je clo z Temu a z Číny',
        html: `<p>Do konce června 2026 byly zásilky do 150 eur bez cla. To skončilo. Dnes se platí:</p>
<ul>
<li><b>Clo 3 € za položku</b> od 1. července 2026, v přepočtu asi 75 Kč. S DPH je to kolem 90 Kč.</li>
<li><b>Manipulační poplatek 2 € za položku</b> od 1. listopadu 2026, tedy asi 50 Kč.</li>
<li><b>DPH 21 %</b> z ceny zboží, ta se platila už dřív.</li>
</ul>
<p>Položka není kus ani balík. Je to jeden druh zboží podle celního sazebníku. Rozhoduje i materiál: tričko z bavlny a tričko z vlny jsou dvě položky.</p>
<table>
<thead><tr><th>Co objednáte</th><th>Položek</th><th>Clo</th><th>Poplatek</th></tr></thead>
<tbody>
<tr><td>3 stejné sklenice</td><td>1</td><td>3 €</td><td>2 €</td></tr>
<tr><td>sklenice a talíř</td><td>2</td><td>6 €</td><td>4 €</td></tr>
<tr><td>sklenice, talíř a sluneční brýle</td><td>3</td><td>9 €</td><td>6 €</td></tr>
</tbody>
</table>
<p>U zásilek nad 150 eur se místo paušálu použije běžná celní sazba podle druhu zboží. Dárek od člověka člověku je do 45 eur bez cla.</p>`,
      },
      {
        h: 'Kdy se clo neplatí',
        html: `<p>Když zboží odchází ze skladu v Evropské unii. Celním řízením už prošlo a podruhé se neclí. Na Temu proto hledejte u zboží údaj o místním nebo evropském skladu. Bývá tam i kratší doba doručení.</p>
<p>Poplatky většinou zaplatíte rovnou v košíku a nic dalšího řešit nemusíte. Podívejte se na konečnou částku těsně před platbou, ne na cenu ve výpisu.</p>
<p>Přišla vám SMS, že máte doplatit clo přes odkaz? Neklikejte. Stav zásilky si ověřte v aplikaci obchodu nebo přímo u dopravce. Jak podobné triky fungují, popisuje článek o [[rady:podvody-na-bazaru|podvodech na bazaru]].</p>`,
      },
      {
        h: 'Vyplatí se to ještě? Příklad',
        html: `<p>Kryt na telefon za 60 Kč, kabel za 80 Kč a ponožky za 70 Kč dají dohromady 210 Kč. Jsou to tři položky z Číny, takže přibude až 270 Kč na cle s DPH a asi 150 Kč na poplatcích. Z 210 Kč je zhruba 630 Kč.</p>
<p>Část nákladů může nést prodejce nebo je schovat do ceny. Porovnávejte proto vždycky konečnou částku. [[kategorie:prislusenstvi-k-telefonum|Příslušenství k telefonům]] nebo [[kategorie:sluchatka|sluchátka]] z českého obchodu vyjdou často podobně, dorazí zítra a reklamovat je budete v češtině.</p>
<p>Smysl dává spíš víc kusů jednoho druhu, protože clo se platí jen jednou.</p>`,
      },
      {
        h: 'Jak se na Temu platí a jak dlouho čekat',
        html: `<ul>
<li><b>Minimální objednávka</b> je podle údajů na webu Temu 220 Kč.</li>
<li><b>Platba:</b> karta, Google Pay nebo PayPal. Dobírku přehledy platebních metod neuvádějí.</li>
<li><b>Doručení:</b> obvykle jeden až dva týdny, z evropského skladu rychleji.</li>
<li><b>Doprava:</b> u většiny objednávek zdarma.</li>
</ul>
<p>Kartu si v účtu neukládejte. Nejlepší je jednorázová virtuální karta, kterou umí vytvořit většina bankovních aplikací.</p>`,
      },
      {
        h: 'Vrácení zboží',
        html: `<p>Temu u většiny zboží nabízí vrácení do 90 dnů. U části elektroniky je lhůta kratší a některé věci, třeba spodní prádlo, vrátit nejdou. První vrácení z každé objednávky je zdarma, další ze stejné objednávky už platíte. Proto posílejte všechno najednou.</p>
<p>Vyfoťte zboží i štítek, než balík předáte, a potvrzení o podání si nechte. Lhůtu 14 dnů na odstoupení od smlouvy vám dává zákon i u obchodu mimo EU, který míří na české zákazníky. Podrobněji to rozebírá článek o [[rady:vraceni-a-reklamace-zbozi-ze-slevy|vracení a reklamaci]].</p>`,
      },
      {
        h: 'Co na Temu radši nekupovat',
        html: `<ul>
<li><b>Nabíječky, adaptéry a svítidla do zásuvky.</b> Špatná izolace může způsobit požár.</li>
<li><b>Hračky pro malé děti</b> s magnety, knoflíkovou baterií nebo drobnými díly.</li>
<li><b>Kosmetiku a doplňky stravy</b> bez složení v češtině.</li>
<li><b>Helmy, autosedačky a ochranné pomůcky.</b> Bez ověřené certifikace nemají cenu.</li>
<li><b>Značkové zboží za zlomek ceny.</b> Pravděpodobně jde o napodobeninu.</li>
</ul>
<p>Není to jen opatrnost. Evropská komise dala v květnu 2026 Temu pokutu 200 milionů eur, protože podcenilo rizika nelegálních výrobků. Od České obchodní inspekce dostalo pokutu milion korun.</p>`,
      },
      {
        h: 'Časté otázky',
        html: `<p><b>Je Temu bezpečné?</b> Peníze za nedoručený balík vám obvykle vrátí. Kvalita a bezpečnost zboží se ale hodně liší. Čtěte recenze s fotkami a rozměry v popisu.</p>
<p><b>Platí se clo i z AliExpressu a Sheinu?</b> Ano, pravidla jsou stejná pro všechny obchody mimo EU.</p>
<p><b>Jsou slevové kupony na Temu pravé?</b> Jen ty přímo v aplikaci nebo z ověřeného webu. Odkazy ze zpráv a kola štěstí na sociálních sítích lákají hlavně na vaše údaje.</p>
<p>Zdroje: <a href="https://www.mesec.cz/clanky/clo-na-levne-balicky-z-asie-startuje-co-to-znamena-pro-zakaznika/" rel="nofollow noopener">Měšec.cz</a>, <a href="https://trade.ec.europa.eu/access-to-markets/cs/news/eu-uplatnuje-na-zasilky-elektronickeho-obchodu-nizke-hodnoty-clo-ve-vysi-3-eur-na-kus" rel="nofollow noopener">Evropská komise</a>, <a href="https://www.skrblik.cz/?p=203633" rel="nofollow noopener">Skrblík.cz</a>, <a href="https://www.temu.com/cz/bgt_purchase_protection.html" rel="nofollow noopener">podmínky Temu</a>, <a href="https://coi.gov.cz/wp-content/uploads/2026/05/2026-05-29-COI-TEMU.docx" rel="nofollow noopener">ČOI</a>. Ověřeno 31. 12. 2026.</p>`,
      },
    ],
    related: ['vraceni-a-reklamace-zbozi-ze-slevy', 'podvody-na-bazaru', 'jak-poznat-falesnou-slevu'],
  },
  {
    slug: 'cashback-jak-funguje',
    title: 'Cashback: jak funguje, kdy peníze přijdou a kdy ne',
    description: 'Co je cashback, jak funguje u portálů, výrobců a bank, od jaké částky vám peníze vyplatí a proč odměna někdy nepřijde. S příkladem výpočtu.',
    perex: 'Cashback znamená, že zaplatíte plnou cenu a část peněz dostanete později zpátky. Zní to jako sleva, ale jeden rozdíl je podstatný: sleva platí hned, na cashback musíte něco udělat a počkat.',
    published: '2026-12-31',
    photo: { alt: 'Žena drží dlouhou účtenku nad otevřenou peněženkou', by: 'kaboompics', url: 'https://www.pexels.com/photo/a-person-holding-a-wallet-4968388/' },
    forCategories: ['elektronika'],
    sections: [
      {
        h: 'Tři druhy cashbacku',
        html: `<table>
<thead><tr><th>Druh</th><th>Co musíte udělat</th><th>Kolik se vrací</th></tr></thead>
<tbody>
<tr><td>Cashbackový portál</td><td>přejít do obchodu přes portál</td><td>nejčastěji 1 až 10 %</td></tr>
<tr><td>Akce výrobce</td><td>zaregistrovat nákup a poslat účtenku</td><td>pevná částka podle modelu</td></tr>
<tr><td>Banka nebo karta</td><td>zapnout nabídku a zaplatit kartou</td><td>procenta u vybraných obchodů</td></tr>
</tbody>
</table>
<p>Druhy se někdy dají spojit. Pračku s akcí výrobce můžete koupit přes portál a zaplatit kartou s odměnou. Vždycky ale ověřte podmínky všech tří.</p>`,
      },
      {
        h: 'Jak funguje cashbackový portál',
        html: `<ol>
<li>Zdarma se zaregistrujete a přihlásíte.</li>
<li>Najdete obchod a <b>přejdete do něj odkazem z portálu</b>.</li>
<li>Nakoupíte ve stejném okně prohlížeče.</li>
<li>Odměna se objeví jako čekající a po uplynutí lhůty na vrácení ji obchod potvrdí.</li>
<li>Peníze si pošlete na účet.</li>
</ol>
<p>Portál dostane od obchodu provizi a o část se s vámi podělí. Proto je registrace zdarma. Kdo za cashback chce poplatek předem, tomu se vyhněte.</p>`,
      },
      {
        h: 'Od kolika peněz vyplácí',
        html: `<table>
<thead><tr><th>Portál</th><th>Nejnižší výplata</th><th>Na co si dát pozor</th></tr></thead>
<tbody>
<tr><td>Tipli</td><td>od 1 Kč</td><td>uvítací bonus až po nasbírání určité částky</td></tr>
<tr><td>Plná peněženka</td><td>od 1 Kč</td><td>porovnejte odměny u svých obchodů, liší se</td></tr>
<tr><td>Refundo</td><td>od 25 Kč</td><td>u malých nákupů počkáte na výplatu déle</td></tr>
<tr><td>Hamty</td><td>od 1 Kč</td><td>roční poplatek až 240 Kč se strhává z odměn</td></tr>
</tbody>
</table>
<p>Údaje uvádí přehled Skrblíka z prosince 2026 a mohou se změnit. Vyberte si jeden portál, kde jsou vaše obvyklé obchody. Když budete střídat tři, snadno ztratíte přehled a na bonusy nikde nedosáhnete.</p>`,
      },
      {
        h: 'Cashback od výrobce: Samsung, LG, Bosch a další',
        html: `<p>U [[kategorie:elektronika|elektroniky]] a domácích spotřebičů vracejí peníze i sami výrobci. Jde o časově omezené akce na konkrétní modely. Postup bývá stejný:</p>
<ul>
<li>zkontrolujte, že je v seznamu <b>přesné označení modelu</b> i <b>obchod</b>, kde kupujete,</li>
<li>schovejte účtenku a vyfoťte štítek s výrobním číslem, než vyhodíte krabici,</li>
<li>nákup zaregistrujte na webu výrobce co nejdřív.</li>
</ul>
<p>Lhůta bývá krátká. U akce Samsungu, která skončila 30. září 2026, bylo na registraci jen 14 dnů od koupě. Kdo ji zmeškal, nedostal nic. Akce navíc může skončit dřív, když se rozdělí všechny bonusy.</p>`,
      },
      {
        h: 'Příklad: sleva, nebo cashback?',
        html: `<p>Televize stojí v jednom obchodě 15 000 Kč s cashbackem 1 500 Kč od výrobce. Jinde ji mají rovnou za 13 700 Kč.</p>
<ul>
<li><b>S cashbackem</b> zaplatíte nakonec 13 500 Kč, ale 1 500 Kč uvidíte třeba až za dva měsíce a musíte si o ně říct.</li>
<li><b>Se slevou</b> zaplatíte 13 700 Kč a máte hotovo.</li>
</ul>
<p>Za dvě stovky rozdílu nemusí papírování stát. Počítejte vždy s cenou, kterou zaplatíte dnes, a s cashbackem jako s bonusem. Jestli je i ta výchozí cena poctivá, poznáte podle návodu, [[rady:jak-poznat-falesnou-slevu|jak odhalit falešnou slevu]]. Na nižší cenu si můžete počkat přes [[/hlidani/|hlídání ceny]].</p>`,
      },
      {
        h: 'Proč cashback nepřišel',
        html: `<ul>
<li><b>Nešli jste přes odkaz portálu.</b> Zpětně to obvykle nejde napravit.</li>
<li><b>Blokování reklam nebo anonymní okno.</b> Na dobu nákupu je vypněte.</li>
<li><b>Cizí slevový kód.</b> Některé obchody pak odměnu neuznají. Spočítejte si, jestli není [[/kupony/|slevový kód]] výhodnější.</li>
<li><b>Vyřazené zboží.</b> Obchod nemusí dávat cashback na celý sortiment.</li>
<li><b>Vrácený nákup.</b> Když zboží pošlete zpět, odměna zmizí.</li>
</ul>
<p>Chybějící odměnu reklamujte u portálu, ne v obchodě. Přiložte číslo objednávky, datum a částku.</p>`,
      },
      {
        h: 'Časté otázky',
        html: `<p><b>Je cashback podvod?</b> U známých portálů ne. Varovné znamení je poplatek předem, slib vysokého výdělku za přivedené lidi nebo žádost o přihlášení do banky.</p>
<p><b>Za jak dlouho peníze přijdou?</b> Obvykle za několik týdnů, protože obchod čeká, jestli zboží nevrátíte.</p>
<p><b>Vyplatí se kvůli cashbacku utratit víc?</b> Ne. Tři procenta z věci, kterou nepotřebujete, jsou pořád devadesát sedm procent ztráty.</p>
<p>Zdroj podmínek portálů: <a href="https://www.skrblik.cz/nakupovani/nakupovani-na-internetu/cashback-vraceni-casti-penez-z-nakupu-na-internetu/" rel="nofollow noopener">Skrblík.cz</a>. Ověřeno 31. 12. 2026.</p>`,
      },
    ],
    related: ['jak-poznat-falesnou-slevu', 'hlidani-ceny-jak-funguje', 'kdy-nakupovat-elektroniku-levne'],
  },
];

export const radaBySlug = (slug: string) => RADY.find((r) => r.slug === slug);
/** Articles a category page links to (its own and its parent's), newest first. */
export const radyForCategory = (slug: string, parent?: string) =>
  RADY.filter((r) => r.forCategories.includes(slug) || (parent ? r.forCategories.includes(parent) : false));
