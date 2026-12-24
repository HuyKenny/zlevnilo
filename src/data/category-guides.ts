/**
 * Buying advice per category, shown under the category list (FacetAbout) as "Jak nakupovat … ve slevě".
 * Written by hand: practical checks before buying discounted goods and when prices usually drop. Only general,
 * verifiable facts (Czech consumer law, labels, standards); nothing about a particular shop's terms.
 */
export interface CategoryGuide {
  /** "elektroniku", "hračky": accusative for "Jak nakupovat … ve slevě". */
  acc: string;
  tips: string[];
  /** When discounts in the category are usually the biggest. */
  when: string;
}

const RETURN = 'Při nákupu na internetu můžete jako spotřebitel od smlouvy odstoupit bez udání důvodu do 14 dnů od převzetí zboží; poštovné za vrácení obvykle platíte vy, pokud obchod neuvádí jinak.';

export const CATEGORY_GUIDES: Record<string, CategoryGuide> = {
  elektronika: {
    acc: 'elektroniku',
    tips: [
      'Porovnávejte přesné označení modelu včetně koncovky. Varianty se liší pamětí, barvou nebo generací a levnější kus bývá často loňský model se stejným názvem.',
      'U nového zboží máte jako spotřebitel 24 měsíců na reklamaci vady, ať koupíte kdekoli. U rozbaleného nebo použitého zboží může obchod tuto lhůtu zkrátit na 12 měsíců, proto u outletových nabídek čtěte popis.',
      'U telefonů, tabletů a notebooků ověřte, zda jde o zboží pro český trh (česká klávesnice, nabíječka s evropskou zástrčkou, záruční servis v ČR).',
      'Sleva z „původní ceny“ nic neříká o tom, za kolik se zboží jinde prodává. Proto u každé akce uvádíme, s čím ji srovnáváme.',
    ],
    when: 'Nejvíc elektroniky zlevňuje v listopadu kolem Black Friday a v povánočních výprodejích. Výrazně levnější bývá i předchozí model, když výrobce uvede novou generaci.',
  },
  'graficke-karty': {
    acc: 'grafické karty',
    tips: [
      'Srovnávejte stejný čip i stejnou velikost paměti: karty se stejným názvem se prodávají s 8 i 16 GB a rozdíl ve výkonu ve hrách je velký.',
      'Ověřte doporučený výkon zdroje a jeho konektory (8pin, 12VHPWR) a délku karty proti místu ve skříni.',
      'Verze od různých výrobců se liší chlazením a hlučností, výkon mají podobný. Levnější varianta s menším chladičem bývá hlasitější.',
    ],
    when: 'Ceny grafických karet kolísají víc než u jiné elektroniky. Nejvýraznější slevy přicházejí po uvedení nové generace, kdy obchody doprodávají starší karty.',
  },
  'disky-ssd': {
    acc: 'disky a SSD',
    tips: [
      'Zkontrolujte rozhraní: SSD M.2 NVMe se do slotu pro M.2 SATA nevejde, nebo v něm nepojede. Starší notebooky a počítače mívají jen SATA.',
      'Nejférovější srovnání je cena za terabajt. Větší disk bývá v přepočtu výrazně levnější.',
      'U SSD sledujte i výdrž zápisu (TBW) a délku záruky výrobce; levné disky bez paměti DRAM bývají pomalejší při dlouhém kopírování.',
    ],
    when: 'Ceny pamětí se mění podle trhu s čipy, takže slevy přicházejí ve vlnách. Velké disky zlevňují hlavně v listopadu a v lednu.',
  },
  sluchatka: {
    acc: 'sluchátka',
    tips: [
      'Sluchátka do uší jsou zboží v ochranném obalu z hygienických důvodů: po rozbalení je nemusíte mít možnost vrátit do 14 dnů. Před otevřením si ověřte, že jsou to ta správná.',
      'Aktivní potlačení hluku (ANC) a podpora kodeků (AAC pro iPhone, LDAC nebo aptX pro Android) dělají velký rozdíl v ceně i v zážitku.',
      'Uváděná výdrž baterie platí obvykle s vypnutým potlačením hluku; se zapnutým bývá kratší.',
    ],
    when: 'Sluchátka patří k nejčastěji zlevňovanému zboží v listopadu a před Vánoci. Starší modely výrazně zlevní po uvedení nástupce.',
  },
  'domaci-spotrebice': {
    acc: 'domácí spotřebiče',
    tips: [
      'Podívejte se na energetický štítek (třídy A až G): u pračky nebo lednice rozdíl ve spotřebě za roky provozu často převýší slevu.',
      'Změřte místo i dveře: velké spotřebiče mají přesné rozměry pro vestavbu a doprava až do bytu bývá placená zvlášť.',
      'Starý spotřebič stejného druhu musí obchod při koupi nového bezplatně převzít. Zda ho odveze přímo při doručení, ověřte v podmínkách dopravy.',
    ],
    when: 'Velké spotřebiče zlevňují kolem Black Friday a v lednu; klimatizace a ventilátory bývají nejlevnější mimo léto, topidla mimo zimu.',
  },
  hracky: {
    acc: 'hračky',
    tips: [
      'Hračky prodávané v EU musí mít označení CE a doporučený věk. Hračky s drobnými díly nejsou pro děti do tří let.',
      'Stejnou hračku najdete pod stejným číslem výrobku v řadě obchodů, podle něj ceny porovnávejte.',
      'U hraček na baterie zkontrolujte, zda jsou baterie v balení a jaký typ hračka potřebuje.',
    ],
    when: 'Před Vánoci ceny hraček spíš rostou a oblíbené kusy mizí. Výrazné slevy přicházejí v lednu, kdy obchody doprodávají vánoční zásoby.',
  },
  lego: {
    acc: 'LEGO stavebnice',
    tips: [
      'Každá sada má pětimístné číslo (např. 42151). Podle něj porovnávejte ceny, názvy se v obchodech liší.',
      'Sady, které LEGO přestalo vyrábět, po čase zdražují. Když se blíží konec výroby, slevy se objevují méně často.',
      'Kompatibilní stavebnice jiných výrobců jsou levnější, ale nejde o originální LEGO.',
    ],
    when: 'LEGO zlevňuje nejčastěji v listopadu, v lednu a v létě, kdy obchody uvolňují místo pro novinky.',
  },
  'spolecenske-hry': {
    acc: 'společenské hry',
    tips: [
      'Ověřte jazyk: levnější zahraniční vydání mívá pravidla i texty na kartách jen v angličtině nebo němčině.',
      'Rozšíření potřebují základní hru, samostatně se hrát nedají.',
      'Podívejte se na počet hráčů a délku partie, ať hra sedne k tomu, kolik vás obvykle hraje.',
    ],
    when: 'Společenské hry zlevňují hlavně po Vánocích a v létě; po vydání nové edice bývá levnější ta předchozí.',
  },
  sport: {
    acc: 'sportovní vybavení',
    tips: [
      'Velikosti se mezi značkami liší. U bot a oblečení vybírejte podle tabulky výrobce v centimetrech, ne podle čísla, které běžně nosíte.',
      'Loňské kolekce mají často jen jinou barvu a bývají zlevněné o desítky procent.',
      'U kol, lyží a bruslí počítejte se seřízením nebo servisem, který bývá placený zvlášť.',
    ],
    when: 'Sezónní zboží je nejlevnější na konci sezóny: lyže a zimní oblečení na jaře, kola a letní vybavení na podzim.',
  },
  moda: {
    acc: 'módu',
    tips: [
      'Velikosti se liší podle značky i střihu. Porovnejte rozměry v tabulce výrobce s oblečením, které vám sedí.',
      RETURN,
      'Na nízké ceně v hlavní sezóně se dá ušetřit méně než na doprodeji minulé kolekce, kde jsou slevy nejvyšší, ale velikosti rychle mizí.',
    ],
    when: 'Největší výprodeje módy začínají po Vánocích a v červenci, na konci zimní a letní sezóny.',
  },
  'krasa-zdravi': {
    acc: 'kosmetiku a drogerii',
    tips: [
      'U parfémů porovnávejte koncentraci: parfémová voda (EDP) je výraznější a vydrží déle než toaletní voda (EDT) stejného jména, proto bývá dražší.',
      'Symbol otevřeného kelímku s číslem (např. 12M) říká, kolik měsíců po otevření se má kosmetika spotřebovat.',
      'Volně prodejné léky a doplňky stravy kupujte jen v lékárnách a obchodech s povolením. U léků vždy čtěte příbalový leták a při užívání jiných léků se poraďte s lékárníkem.',
      'Kosmetika v ochranném obalu, který jste otevřeli, se z hygienických důvodů nemusí dát vrátit.',
    ],
    when: 'Parfémy a dárkové sady zlevňují nejvíc po Vánocích. Drogerie má časté akce typu „druhý kus za polovinu“, kde se vyplatí přepočítat cenu za kus.',
  },
  'dum-zahrada': {
    acc: 'zboží pro dům a zahradu',
    tips: [
      'U nábytku zkontrolujte rozměry i to, zda je cena se sestavením. Nadrozměrné zásilky mívají dražší dopravu, kterou do srovnání započítejte.',
      'U zahradní techniky porovnávejte výkon, záběr a typ pohonu (aku, elektrický, benzínový). Akumulátory a nabíječky se u levnějších sad často prodávají zvlášť.',
      RETURN,
    ],
    when: 'Zahradní technika a nábytek jsou nejlevnější na konci sezóny, v září a říjnu. Na jaře slevy rychle mizí.',
  },
  kuchyne: {
    acc: 'vybavení kuchyně',
    tips: [
      'U nádobí ověřte, zda je vhodné na váš sporák: na indukci fungují jen hrnce a pánve s magnetickým dnem.',
      'Sada vyjde levněji než jednotlivé kusy, ale jen pokud opravdu použijete všechny.',
      'U kuchyňských robotů porovnávejte příkon, objem mísy a příslušenství v balení; nástavce se dokupují draze.',
    ],
    when: 'Kuchyňské vybavení zlevňuje kolem Black Friday a v lednu; před Vánoci jsou slevy hlavně na dárkové sady.',
  },
  zvirata: {
    acc: 'chovatelské potřeby',
    tips: [
      'U krmiv srovnávejte cenu za kilogram. Velké balení bývá výrazně levnější, ale vyplatí se jen tehdy, když ho zvíře stihne spotřebovat.',
      'Podívejte se na složení: na prvním místě by mělo být maso a jeho podíl v procentech.',
      'Krmivo měňte postupně během několika dnů, náhlá změna může zvířeti způsobit zažívací potíže.',
    ],
    when: 'Krmiva a stelivo mají akce průběžně po celý rok. Vyplatí se nastavit hlídání ceny oblíbeného krmiva a nakoupit do zásoby.',
  },
  potraviny: {
    acc: 'potraviny a nápoje',
    tips: [
      'Srovnávejte cenu za kilogram nebo litr, ne za balení.',
      '„Minimální trvanlivost do“ znamená, že potravina je po tomto datu obvykle stále v pořádku. „Spotřebujte do“ je datum, po kterém se jíst nemá.',
      'Alkohol se prodává jen osobám starším 18 let, obchod může při převzetí chtít doklad.',
    ],
    when: 'Potraviny a nápoje mají akce každý týden. Alkohol a sladkosti zlevňují nejvíc po Vánocích a po Velikonocích.',
  },
  knihy: {
    acc: 'knihy',
    tips: [
      'V Česku neplatí pevné ceny knih, stejný titul tak může stát v různých obchodech velmi rozdílně.',
      'Porovnávejte stejné vydání: vázaná a brožovaná kniha nebo nové a staré vydání mají jiné ceny.',
      'Elektronická a audio verze bývají levnější, ale nedají se půjčit ani prodat dál.',
    ],
    when: 'Knihy zlevňují nejvíc v lednu a během knižních akcí obchodů; novinky bývají nejdražší první týdny po vydání.',
  },
  'auto-moto': {
    acc: 'auto-moto zboží',
    tips: [
      'U pneumatik najdete na boku kód DOT, jehož poslední čtyři číslice říkají týden a rok výroby. Nová pneumatika může být rok nebo dva skladem, vyplatí se to vědět.',
      'Štítek EU u pneumatik ukazuje valivý odpor (spotřeba), přilnavost na mokru a hluk. Přilnavost na mokru je pro bezpečnost nejdůležitější.',
      'V Česku musíte mít zimní pneumatiky od 1. listopadu do 31. března, pokud je na silnici sníh, led nebo námraza. Minimální hloubka dezénu zimní pneumatiky osobního auta je 4 mm.',
      'Do srovnání ceny pneumatik započítejte přezutí a vyvážení.',
    ],
    when: 'Zimní pneumatiky jsou nejlevnější na jaře a v létě, letní na podzim. V říjnu a listopadu ceny zimních pneumatik rostou.',
  },
  sluzby: {
    acc: 'služby a předplatné',
    tips: [
      'Zjistěte, kolik předplatné stojí po skončení akce. Zvýhodněná cena platí většinou jen na první měsíce.',
      'Většina předplatných se automaticky prodlužuje. Poznamenejte si datum, kdy jde zrušit bez poplatku.',
      'Roční platba bývá levnější než měsíční, ale peníze za nevyužité měsíce se zpravidla nevracejí.',
    ],
    when: 'Služby a předplatné mají největší akce kolem Black Friday a na začátku roku.',
  },
  // 24. 12. 2026: new categories
  nabytek: {
    acc: 'nábytek',
    tips: [
      'Změřte místo i cestu do bytu (dveře, výtah, schodiště). Rozměry v popisu bývají vnější, u sedaček rozložené i složené.',
      'Ověřte, zda nábytek přijde smontovaný a zda je montáž v ceně. Doprava velkých kusů bývá placená zvlášť a často jen před dům.',
      'I u nábytku z e-shopu máte 14 dní na odstoupení od smlouvy, náklady na vrácení objemného zboží ale obvykle nesete vy. Kolik stojí zpětná doprava, najdete v obchodních podmínkách.',
    ],
    when: 'Nábytek zlevňuje hlavně v lednu a při letních výprodejích kolekcí, zahradní nábytek na konci léta.',
  },
  'detske-zbozi': {
    acc: 'dětské zboží',
    tips: [
      'Nové autosedačky se od září 2024 smějí v EU prodávat jen se schválením podle předpisu OSN R129 (i-Size). Podívejte se na oranžový štítek na sedačce.',
      'U kočárků porovnávejte, co je v setu (hluboká korba, sportovní sedačka, autosedačka), hmotnost a rozměry po složení. Stejný model se prodává v různých kombinacích.',
      'Hygienické zboží (dudlíky, odsávačky, lahve) v zapečetěném obalu po rozbalení vrátit nemusíte moci: zákon dovoluje odstoupení u takového zboží vyloučit.',
    ],
    when: 'Kočárky a autosedačky zlevňují při výměně modelových řad, obvykle začátkem roku; dětské oblečení a obuv na konci sezóny.',
  },
  'mobilni-telefony': {
    acc: 'mobilní telefon',
    tips: [
      'Porovnávejte přesnou variantu: paměť, barvu a verzi pro EU. Dovozové kusy nemusí podporovat všechna česká pásma a mívají jiné záruční podmínky.',
      'U použitých a repasovaných telefonů může prodejce zkrátit odpovědnost za vady na 12 měsíců. Délku najdete v popisu nabídky.',
      'Nabíječka v balení u většiny nových modelů není, počítejte s ní v ceně.',
    ],
    when: 'Vlajkové modely zlevňují hlavně po uvedení nástupce (iPhone v září, Samsung Galaxy S začátkem roku) a kolem Black Friday.',
  },
  'notebooky-pocitace': {
    acc: 'notebooky a počítače',
    tips: [
      'Kontrolujte celou konfiguraci (procesor, paměť, disk, displej): pod jedním názvem modelu se prodává řada variant s rozdílnou cenou.',
      'Ověřte operační systém. Notebooky bez Windows (FreeDOS, Linux) bývají levnější, licence pak stojí navíc.',
      'Česká klávesnice není samozřejmost u dovozových kusů, podívejte se do popisu.',
    ],
    when: 'Notebooky zlevňují kolem Black Friday, v lednu a v srpnu před začátkem školního roku.',
  },
  televize: {
    acc: 'televizi',
    tips: [
      'Česká pozemní televize vysílá v DVB-T2 s kodekem HEVC (H.265). Bez jeho podpory budete potřebovat set-top box.',
      'Porovnávejte přesné označení modelu: podobně pojmenované řady se liší panelem, obnovovací frekvencí i jasem.',
      'Energetický štítek televizí uvádí spotřebu zvlášť pro běžný obraz (SDR) a pro HDR.',
    ],
    when: 'Televize zlevňují kolem Black Friday a na jaře, kdy výrobci uvádějí nové řady a doprodávají loňské.',
  },
  alkohol: {
    acc: 'alkohol',
    tips: [
      'Alkohol se prodává jen lidem starším 18 let. Kurýr může při předání ověřit věk.',
      'Porovnávejte cenu za litr: akce bývá na jiný objem lahve (0,5 l, 0,7 l, 1 l), než jaký znáte z obchodu.',
      'U dárkových balení zkontrolujte, co je navíc (skleničky, krabice). Stejná lahev bez balení bývá levnější.',
    ],
    when: 'Nabídka je největší před Vánoci, výrazné slevy na dárková balení přicházejí v lednu.',
  },
  lekarna: {
    acc: 'léky a zdravotnické potřeby',
    tips: [
      'Lékárna, která prodává léky přes internet, musí mít na webu společné logo EU s odkazem do seznamu SÚKL. Podle něj poznáte, že výdej je legální.',
      'Porovnávejte cenu za tabletu nebo dávku: stejný lék se prodává v baleních s různým počtem kusů.',
      'Doplňky stravy nejsou léky. Dozor nad nimi má Státní zemědělská a potravinářská inspekce jako nad potravinami a jejich účinky se neověřují jako u léčiv.',
    ],
    when: 'Léky na nachlazení bývají v akcích na podzim a v zimě, vitamíny a doplňky stravy často v lednu.',
  },
};
