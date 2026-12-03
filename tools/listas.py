"""Listas de películas (sección «Listas» de la app): mejores por género, época, país y temas.

    python tools/listas.py [--datos <carpeta con los .tsv.gz de IMDb>]   ->  app/data/listas.json

Fuentes:
- IMDb (datasets.imdbws.com, uso personal): nota, votos, géneros, año, duración y dirección de cada película.
- Wikidata: título en español, país e id de FilmAffinity (por lotes, con el id de IMDb).
- Temas (giros finales, mejores finales, intriga, antibélicas…): selección de Filora (abajo, TEMAS), buscada en IMDb
  por título y año. FilmAffinity no deja leer sus listas desde un programa (responde 403).
El orden de cada lista es la nota ponderada de IMDb (la de su top 250: con pocos votos se acerca a la media).
La app añade «Estrenos más esperados» (de la cartelera) y tus propias listas.
Lo rehace el flujo mensual premios.yml.
"""
import argparse
import gzip
import io
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "app" / "data" / "listas.json"
CACHE = ROOT / "data" / "cache" / "listas_wd.json"
BASE = "https://datasets.imdbws.com/"
MIN_VOTOS = 10000
MIN_TEMAS = 2000  # las de los temas pueden tener menos votos (Cría cuervos, Estiu 1993…)
UA = {"User-Agent": "Filora/1.0 (listas de películas, uso personal)"}

GEN = {"Action": "Acción", "Adventure": "Aventura", "Animation": "Animación", "Sci-Fi": "Ciencia ficción", "Comedy": "Comedia",
       "Crime": "Crimen", "Drama": "Drama", "Fantasy": "Fantasía", "Horror": "Terror", "Thriller": "Thriller", "Romance": "Romance",
       "Musical": "Musical", "Music": "Musical", "War": "Bélico", "Western": "Western", "Mystery": "Misterio", "Biography": "Biográfico",
       "History": "Histórico", "Family": "Familiar", "Documentary": "Documental", "Sport": "Deporte", "Film-Noir": "Cine negro"}

# id, nombre, descripción, géneros de IMDb (todos deben estar), mínimo de votos
GENEROS = [
    ("aventura", "Las mejores películas de aventuras", "Viajes, tesoros, selvas y mapas: las aventuras mejor valoradas de la historia.", ["Adventure"], 30000),
    ("romance", "Las mejores películas románticas", "Historias de amor que siguen funcionando, de los clásicos a hoy.", ["Romance"], 25000),
    ("belicas", "Las mejores películas bélicas", "Guerras de todas las épocas, en las trincheras y fuera de ellas.", ["War"], 20000),
    ("terror", "Las mejores películas de terror", "Las que mejor dan miedo según millones de votos.", ["Horror"], 25000),
    ("comedia", "Las mejores comedias", "Para reír: comedias de todas las épocas con la mejor nota.", ["Comedy"], 30000),
    ("scifi", "La mejor ciencia ficción", "Futuros, viajes espaciales e inteligencias artificiales.", ["Sci-Fi"], 30000),
    ("animacion", "Las mejores películas de animación", "Pixar, Ghibli, Disney, stop-motion y mucho más.", ["Animation"], 20000),
    ("western", "Los mejores westerns", "Duelos, diligencias y el Oeste, del clásico al crepuscular.", ["Western"], 15000),
    ("crimen", "Las mejores de crimen y mafias", "Gánsteres, policías y delincuentes.", ["Crime"], 30000),
    ("thriller", "Los mejores thrillers", "Tensión de principio a fin.", ["Thriller"], 30000),
    ("misterio", "Los mejores misterios", "Enigmas, investigaciones y preguntas sin respuesta fácil.", ["Mystery"], 25000),
    ("fantasia", "La mejor fantasía", "Magia, mundos imposibles y criaturas.", ["Fantasy"], 30000),
    ("accion", "Las mejores películas de acción", "Persecuciones, peleas y explosiones con nota alta.", ["Action"], 40000),
    ("drama", "Los mejores dramas", "Las películas que más han conmovido.", ["Drama"], 50000),
    ("musicales", "Los mejores musicales y películas de música", "Canciones, bandas, conciertos y bailes.", ["Musical"], 10000),
    ("biograficas", "Las mejores biografías", "Vidas reales llevadas al cine.", ["Biography"], 25000),
    ("historicas", "Las mejores películas históricas", "La historia contada en el cine.", ["History"], 20000),
    ("documentales", "Los mejores documentales", "Realidad mejor que la ficción.", ["Documentary"], 10000),
    ("deporte", "Las mejores películas de deporte", "Rings, campos, pistas y remontadas.", ["Sport"], 15000),
    ("familiar", "Para ver en familia", "Para todas las edades sin aburrir a nadie.", ["Family"], 25000),
    ("negro", "Cine negro clásico", "Detectives, femmes fatales y sombras de los años 40 y 50.", ["Film-Noir"], 10000),
]

PAISES = [  # id, nombre, descripción, Q del país en Wikidata
    ("espana", "Cine español imprescindible", "Lo mejor del cine hecho en España.", "Q29"),
    ("japon", "Cine japonés", "De Kurosawa y Ozu a Miyazaki y Hamaguchi.", "Q17"),
    ("corea", "Cine coreano", "Bong Joon-ho, Park Chan-wook y la nueva ola coreana.", "Q884"),
    ("francia", "Cine francés", "Nouvelle vague, policíacos y comedias francesas.", "Q142"),
    ("italia", "Cine italiano", "Neorrealismo, Fellini, spaghetti western y más.", "Q38"),
    ("mexico", "Cine mexicano", "Del cine de oro a Cuarón, Iñárritu y Del Toro.", "Q96"),
    ("argentina", "Cine argentino", "Campanella, Szifron, Martel y compañía.", "Q414"),
]

# temas: selección de Filora (título en IMDb, año)
TEMAS = {
    "giros": ("Los mejores giros finales", "Películas con un giro que lo cambia todo. Mejor sin leer nada antes.", [
        ("The Sixth Sense", 1999), ("The Usual Suspects", 1995), ("Fight Club", 1999), ("Se7en", 1995), ("The Others", 2001),
        ("Memento", 2000), ("The Prestige", 2006), ("Shutter Island", 2010), ("Oldboy", 2003), ("Psycho", 1960),
        ("Planet of the Apes", 1968), ("Witness for the Prosecution", 1957), ("Primal Fear", 1996), ("Diabolique", 1955),
        ("Gone Girl", 2014), ("Contratiempo", 2016), ("Orphan", 2009), ("Saw", 2004), ("Identity", 2003), ("The Village", 2004),
        ("Unbreakable", 2000), ("Arrival", 2016), ("Get Out", 2017), ("Predestination", 2014), ("Coherence", 2013),
        ("A Tale of Two Sisters", 2003), ("El secreto de sus ojos", 2009), ("Abre los ojos", 1997), ("Tesis", 1996),
        ("El orfanato", 2007), ("The Game", 1997), ("Fracture", 2007), ("Incendies", 2010), ("The Sting", 1973),
        ("Ex Machina", 2014), ("The Wicker Man", 1973), ("El cuerpo", 2012), ("Now You See Me", 2013)]),
    "finales": ("Los mejores finales", "Últimas escenas que se quedan contigo mucho después de los créditos.", [
        ("Casablanca", 1942), ("The Graduate", 1967), ("Thelma & Louise", 1991), ("The Shawshank Redemption", 1994),
        ("Nuovo Cinema Paradiso", 1988), ("City Lights", 1931), ("Some Like It Hot", 1959), ("The Godfather", 1972),
        ("Butch Cassidy and the Sundance Kid", 1969), ("The Truman Show", 1998), ("Inception", 2010), ("No Country for Old Men", 2007),
        ("2001: A Space Odyssey", 1968), ("Blade Runner", 1982), ("Taxi Driver", 1976), ("La La Land", 2016), ("Whiplash", 2014),
        ("Lost in Translation", 2003), ("Before Sunset", 2004), ("The Third Man", 1949), ("Brazil", 1985), ("The Mist", 2007),
        ("Dead Poets Society", 1989), ("The Thing", 1982), ("La vita è bella", 1997), ("Toy Story 3", 2010),
        ("The Lord of the Rings: The Return of the King", 2003), ("Interstellar", 2014), ("The Apartment", 1960), ("Rocky", 1976),
        ("Les quatre cents coups", 1959), ("Portrait de la jeune fille en feu", 2019), ("Aftersun", 2022), ("Call Me by Your Name", 2017),
        ("Chinatown", 1974), ("The Departed", 2006), ("Planet of the Apes", 1968), ("Gran Torino", 2008)]),
    "intriga": ("Máxima intriga", "Suspense, investigaciones y sospechosos: imposible dejar de mirar.", [
        ("Rear Window", 1954), ("North by Northwest", 1959), ("Vertigo", 1958), ("Zodiac", 2007), ("Prisoners", 2013),
        ("The Silence of the Lambs", 1991), ("Salinui chueok", 2003), ("El secreto de sus ojos", 2009), ("Gone Girl", 2014),
        ("Knives Out", 2019), ("Murder on the Orient Express", 1974), ("Rope", 1948), ("The Conversation", 1974), ("Chinatown", 1974),
        ("L.A. Confidential", 1997), ("Mystic River", 2003), ("Wind River", 2017), ("The Girl with the Dragon Tattoo", 2011),
        ("Sicario", 2015), ("Insomnia", 2002), ("La isla mínima", 2014), ("Searching", 2018), ("Dial M for Murder", 1954),
        ("Anatomie d'une chute", 2023), ("Beoning", 2018), ("Decision to Leave", 2022), ("Gone Baby Gone", 2007), ("Enemy", 2013),
        ("Ah-ga-ssi", 2016), ("12 Angry Men", 1957), ("Wait Until Dark", 1967), ("The Night of the Hunter", 1955),
        ("Les diaboliques", 1955), ("Que Dios nos perdone", 2016), ("No habrá paz para los malvados", 2011)]),
    "antibelicas": ("Antibelicistas", "Películas que muestran el horror y el sinsentido de la guerra.", [
        ("Paths of Glory", 1957), ("All Quiet on the Western Front", 1930), ("Im Westen nichts Neues", 2022), ("Apocalypse Now", 1979),
        ("Full Metal Jacket", 1987), ("Platoon", 1986), ("The Deer Hunter", 1978), ("Idi i smotri", 1985), ("Hotaru no haka", 1988),
        ("Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb", 1964), ("The Thin Red Line", 1998),
        ("La grande illusion", 1937), ("Johnny Got His Gun", 1971), ("Born on the Fourth of July", 1989), ("Letters from Iwo Jima", 2006),
        ("Jarhead", 2005), ("The Hurt Locker", 2008), ("Vals Im Bashir", 2008), ("1917", 2019), ("Das Boot", 1981),
        ("Ivanovo detstvo", 1962), ("Land and Freedom", 1995), ("¡Ay, Carmela!", 1990), ("Mientras dure la guerra", 2019), ("Joyeux Noël", 2005),
        ("La lengua de las mariposas", 1999), ("Hacksaw Ridge", 2016), ("Grave of the Fireflies", 1988)]),
    "atracos": ("Atracos perfectos", "Bandas, planes milimétricos y algo que siempre sale mal.", [
        ("Heat", 1995), ("Du rififi chez les hommes", 1955), ("The Killing", 1956), ("Reservoir Dogs", 1992), ("Ocean's Eleven", 2001),
        ("Inside Man", 2006), ("The Italian Job", 1969), ("Dog Day Afternoon", 1975), ("The Town", 2010), ("Baby Driver", 2017),
        ("Hell or High Water", 2016), ("The Sting", 1973), ("Thief", 1981), ("Le cercle rouge", 1970), ("The Asphalt Jungle", 1950),
        ("Logan Lucky", 2017), ("Snatch", 2000), ("Lock, Stock and Two Smoking Barrels", 1998), ("Widows", 2018),
        ("Bob le flambeur", 1956), ("Topkapi", 1964), ("How to Steal a Million", 1966), ("The Thomas Crown Affair", 1968),
        ("Point Break", 1991), ("The Bank Job", 2008), ("Inception", 2010), ("Celda 211", 2009)]),
    "tiempo": ("Viajes en el tiempo", "Paradojas, bucles y segundas oportunidades.", [
        ("Back to the Future", 1985), ("12 Monkeys", 1995), ("Primer", 2004), ("Looper", 2012), ("Edge of Tomorrow", 2014),
        ("Groundhog Day", 1993), ("Predestination", 2014), ("Los cronocrímenes", 2007), ("The Terminator", 1984),
        ("Terminator 2: Judgment Day", 1991), ("Interstellar", 2014), ("Tenet", 2020), ("About Time", 2013), ("Donnie Darko", 2001),
        ("Source Code", 2011), ("Palm Springs", 2020), ("Time Bandits", 1981), ("Kimi no na wa.", 2016), ("Happy Death Day", 2017),
        ("Deja Vu", 2006), ("The Time Machine", 1960), ("Midnight in Paris", 2011), ("Harry Potter and the Prisoner of Azkaban", 2004),
        ("Frequency", 2000), ("Triangle", 2009), ("Durante la tormenta", 2018), ("Bill & Ted's Excellent Adventure", 1989)]),
    "distopias": ("Distopías", "Futuros que salieron mal (y que a veces se parecen demasiado al presente).", [
        ("Children of Men", 2006), ("Blade Runner", 1982), ("Brazil", 1985), ("Gattaca", 1997), ("A Clockwork Orange", 1971),
        ("Metropolis", 1927), ("Mad Max: Fury Road", 2015), ("The Matrix", 1999), ("Minority Report", 2002), ("V for Vendetta", 2005),
        ("Snowpiercer", 2013), ("The Hunger Games", 2012), ("Equilibrium", 2002), ("Fahrenheit 451", 1966), ("Soylent Green", 1973),
        ("THX 1138", 1971), ("WALL·E", 2008), ("Never Let Me Go", 2010), ("The Lobster", 2015), ("Elysium", 2013), ("Dredd", 2012),
        ("Logan's Run", 1976), ("Idiocracy", 2006), ("El hoyo", 2019), ("Blade Runner 2049", 2017), ("Akira", 1988), ("District 9", 2009)]),
    "pensar": ("Para darle vueltas", "Películas que te dejan pensando (y con ganas de volver a verlas).", [
        ("Inception", 2010), ("Primer", 2004), ("Memento", 2000), ("Mulholland Dr.", 2001), ("Eternal Sunshine of the Spotless Mind", 2004),
        ("The Matrix", 1999), ("Donnie Darko", 2001), ("Synecdoche, New York", 2008), ("Being John Malkovich", 1999), ("Paprika", 2006),
        ("Enemy", 2013), ("Coherence", 2013), ("Arrival", 2016), ("Annihilation", 2018), ("Stalker", 1979), ("Solaris", 1972),
        ("Persona", 1966), ("8½", 1963), ("Lost Highway", 1997), ("Upstream Color", 2013), ("Abre los ojos", 1997), ("Mr. Nobody", 2009),
        ("The Prestige", 2006), ("Everything Everywhere All at Once", 2022), ("Under the Skin", 2013), ("Tenet", 2020), ("Her", 2013)]),
    "cine": ("Cine dentro del cine", "Rodajes, estrellas, salas y el amor por las películas.", [
        ("Sunset Boulevard", 1950), ("Singin' in the Rain", 1952), ("8½", 1963), ("La nuit américaine", 1973), ("Nuovo Cinema Paradiso", 1988),
        ("The Player", 1992), ("Ed Wood", 1994), ("Boogie Nights", 1997), ("Hugo", 2011), ("The Artist", 2011), ("Mulholland Dr.", 2001),
        ("Once Upon a Time in... Hollywood", 2019), ("Babylon", 2022), ("The Fabelmans", 2022), ("Argo", 2012), ("Barton Fink", 1991),
        ("Bowfinger", 1999), ("Tropic Thunder", 2008), ("Le mépris", 1963), ("Living in Oblivion", 1995), ("The Disaster Artist", 2017),
        ("El espíritu de la colmena", 1973), ("Competencia oficial", 2021), ("Mank", 2020), ("Empire of Light", 2022)]),
    "juicios": ("Juicios y tribunales", "Abogados, jurados y veredictos.", [
        ("12 Angry Men", 1957), ("To Kill a Mockingbird", 1962), ("Witness for the Prosecution", 1957), ("Anatomy of a Murder", 1959),
        ("A Few Good Men", 1992), ("Philadelphia", 1993), ("Kramer vs. Kramer", 1979), ("Judgment at Nuremberg", 1961),
        ("Primal Fear", 1996), ("Inherit the Wind", 1960), ("The Verdict", 1982), ("In the Name of the Father", 1993),
        ("Anatomie d'une chute", 2023), ("The Trial of the Chicago 7", 2020), ("My Cousin Vinny", 1992), ("Jodaeiye Nader az Simin", 2011),
        ("Erin Brockovich", 2000), ("The Lincoln Lawyer", 2011), ("Argentina, 1985", 2022), ("The Accused", 1988),
        ("Paths of Glory", 1957), ("Dark Waters", 2019)]),
    "carretera": ("En la carretera", "Road movies: el viaje importa más que el destino.", [
        ("Thelma & Louise", 1991), ("Easy Rider", 1969), ("Little Miss Sunshine", 2006), ("Paris, Texas", 1984), ("Smultronstället", 1957),
        ("The Straight Story", 1999), ("Y tu mamá también", 2001), ("Nomadland", 2020), ("Into the Wild", 2007), ("Midnight Run", 1988),
        ("Rain Man", 1988), ("Sideways", 2004), ("Diarios de motocicleta", 2004), ("Planes, Trains & Automobiles", 1987), ("Badlands", 1973),
        ("Nebraska", 2013), ("Green Book", 2018), ("Central do Brasil", 1998), ("O Brother, Where Art Thou?", 2000), ("The Motorcycle Diaries", 2004), ("Tucker and Dale vs Evil", 2010)]),
    "crecer": ("Hacerse mayor", "Infancia, adolescencia y el momento en que todo cambia.", [
        ("Stand by Me", 1986), ("Les quatre cents coups", 1959), ("Boyhood", 2014), ("Lady Bird", 2017), ("Moonlight", 2016),
        ("Dead Poets Society", 1989), ("Call Me by Your Name", 2017), ("The Breakfast Club", 1985), ("Almost Famous", 2000),
        ("Aftersun", 2022), ("Cria Cuervos", 1976), ("Mid90s", 2018), ("The Perks of Being a Wallflower", 2012), ("Superbad", 2007),
        ("Eighth Grade", 2018), ("Licorice Pizza", 2021), ("Fanny och Alexander", 1982), ("Mitt liv som hund", 1985),
        ("Good Will Hunting", 1997), ("Billy Elliot", 2000), ("Rushmore", 1998), ("Summer 1993", 2017), ("20,000 Species of Bees", 2023),
        ("Ratcatcher", 1999), ("The Florida Project", 2017)]),
    "llorar": ("Para llorar a gusto", "Pañuelos a mano: las que más emocionan.", [
        ("Hotaru no haka", 1988), ("Schindler's List", 1993), ("La vita è bella", 1997), ("The Green Mile", 1999), ("Million Dollar Baby", 2004),
        ("Up", 2009), ("Coco", 2017), ("Hachi: A Dog's Tale", 2009), ("Manchester by the Sea", 2016), ("Mar adentro", 2004),
        ("Ikiru", 1952), ("The Pianist", 2002), ("Atonement", 2007), ("Brokeback Mountain", 2005), ("Big Fish", 2003),
        ("Nuovo Cinema Paradiso", 1988), ("Aftersun", 2022), ("The Notebook", 2004), ("A Monster Calls", 2016), ("Dancer in the Dark", 2000),
        ("The Elephant Man", 1980), ("Ladri di biciclette", 1948), ("Tôkyô monogatari", 1953), ("Amour", 2012), ("Lo imposible", 2012),
        ("Past Lives", 2023), ("Grave of the Fireflies", 1988)]),
}

GRUPOS = [("temas", "Temas"), ("generos", "Géneros"), ("epocas", "Épocas"), ("paises", "Países"), ("especiales", "Especiales")]


def bajar(nombre, carpeta):
    if carpeta:
        p = Path(carpeta) / nombre
        if p.exists():
            return gzip.open(p, "rt", encoding="utf-8")
    print("  descargando", nombre)
    with urllib.request.urlopen(urllib.request.Request(BASE + nombre, headers=UA), timeout=300) as r:
        return gzip.open(io.BytesIO(r.read()), "rt", encoding="utf-8")


def ponderada(r, v, m=25000, c=6.9):
    return (v / (v + m)) * r + (m / (v + m)) * c


def wikidata(tts):
    """{tt: [título es, país es, Q país, id FA, Q]} por lotes de 300 (con copia en disco)."""
    try:
        cache = json.loads(CACHE.read_text(encoding="utf-8"))
    except Exception:
        cache = {}
    faltan = [t for t in tts if t not in cache]
    for i in range(0, len(faltan), 300):
        lote = faltan[i:i + 300]
        q = ('SELECT ?i ?f ?es ?p ?pl ?fa WHERE { VALUES ?i { %s } ?f wdt:P345 ?i . '
             'OPTIONAL { ?f rdfs:label ?es FILTER(LANG(?es) = "es") } '
             'OPTIONAL { ?f wdt:P495 ?p . ?p rdfs:label ?pl FILTER(LANG(?pl) = "es") } '
             'OPTIONAL { ?f wdt:P480 ?fa } }') % " ".join(f'"{t}"' for t in lote)
        for intento in range(4):
            try:
                req = urllib.request.Request("https://query.wikidata.org/sparql", data=urllib.parse.urlencode({"query": q, "format": "json"}).encode(),
                                             headers={**UA, "Accept": "application/sparql-results+json"})
                with urllib.request.urlopen(req, timeout=90) as r:
                    filas = json.loads(r.read().decode("utf-8"))["results"]["bindings"]
                break
            except Exception as e:
                print("   Wikidata:", e)
                time.sleep(10 * (intento + 1))
        else:
            continue
        for t in lote:
            cache.setdefault(t, ["", [], [], "", ""])
        for b in filas:
            x = cache[b["i"]["value"]]
            if "es" in b and not x[0]:
                x[0] = b["es"]["value"]
            if "p" in b:
                pq = b["p"]["value"].rsplit("/", 1)[1]
                if pq not in x[2]:
                    x[2].append(pq)
                    x[1].append(b.get("pl", {}).get("value", ""))
            if "fa" in b and not x[3]:
                x[3] = b["fa"]["value"]
            x[4] = b["f"]["value"].rsplit("/", 1)[1]
        print(f"   Wikidata {min(i + 300, len(faltan))}/{len(faltan)}")
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
        time.sleep(1.5)
    return cache


def carteles(tts):
    """{tt: id de la imagen de IMDb} por su buscador (6 a la vez, con copia en disco). La app la monta como
    https://m.media-amazon.com/images/M/<id>._V1_SX342.jpg."""
    sys.path.insert(0, str(ROOT / "tools"))
    import re
    from concurrent.futures import ThreadPoolExecutor
    import webs
    fich = CACHE.with_name("listas_carteles.json")
    try:
        cache = json.loads(fich.read_text(encoding="utf-8"))
    except Exception:
        cache = {}
    faltan = [t for t in tts if t not in cache]

    def una(tt):
        for x in webs.sugerencias_imdb(tt):
            if x.get("id") == tt:
                m = re.search(r"/images/M/([^/]+?)\._V1_", (x.get("i") or {}).get("imageUrl", ""))
                return tt, m.group(1) if m else ""
        return tt, ""
    for i in range(0, len(faltan), 120):
        with ThreadPoolExecutor(max_workers=6) as ex:
            cache.update(dict(ex.map(una, faltan[i:i + 120])))
        print(f"   carteles {min(i + 120, len(faltan))}/{len(faltan)}")
        fich.write_text(json.dumps(cache), encoding="utf-8")
    return cache


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--datos", help="carpeta con title.basics/ratings/crew y name.basics (.tsv.gz) ya descargados")
    a = ap.parse_args()

    print("Notas de IMDb…")
    nota = {}
    with bajar("title.ratings.tsv.gz", a.datos) as f:
        next(f)
        for l in f:
            t, r, v = l.rstrip("\n").split("\t")
            if int(v) >= MIN_TEMAS:
                nota[t] = (float(r), int(v))
    print("Películas…")
    P, por_titulo = {}, {}
    with bajar("title.basics.tsv.gz", a.datos) as f:
        next(f)
        for l in f:
            c = l.rstrip("\n").split("\t")
            if c[1] != "movie" or c[0] not in nota or c[4] == "1" or not c[5].isdigit():
                continue
            P[c[0]] = {"tt": c[0], "o": c[3], "a": int(c[5]), "m": int(c[7]) if c[7].isdigit() else None,
                       "gi": [g for g in c[8].split(",") if g != "\\N"], "r": nota[c[0]][0], "v": nota[c[0]][1]}
            for t in {c[2].lower(), c[3].lower()}:
                por_titulo.setdefault(t, []).append(c[0])
    print(" ", sum(p["v"] >= MIN_VOTOS for p in P.values()), "películas con ≥", MIN_VOTOS, "votos")

    def buscar(titulo, anio):
        cand = [P[t] for t in por_titulo.get(titulo.lower(), []) if abs(P[t]["a"] - anio) <= 1]
        return max(cand, key=lambda x: x["v"])["tt"] if cand else None

    listas = []
    hoy = time.localtime().tm_year
    print("Wikidata (título en español, país e id de FilmAffinity)…")
    cand = [t for t, p in P.items() if p["v"] >= 15000 or (p["v"] >= MIN_VOTOS and p["r"] >= 7.0)]
    temas = {buscar(t, y) for _, _, pelis in TEMAS.values() for t, y in pelis} - {None}
    W = wikidata(sorted(set(cand) | temas))
    # solo las que tienen ficha en FilmAffinity: deja fuera las de votos inflados en IMDb que en España no conoce nadie
    # y fuera las de países donde IMDb recibe votaciones en masa (12th Fail, The Chaos Class, Maratonci…), que copan los tops
    INFLADAS = {"Q668", "Q43", "Q403", "Q843", "Q902", "Q79", "Q36704", "Q838261"}
    en_fa = lambda t: bool((W.get(t) or ["", [], [], ""])[3]) and not (set((W.get(t) or ["", [], []])[2]) & INFLADAS)

    def top(filtro, n=50, m=25000, minv=MIN_VOTOS):
        L = [p for p in P.values() if p["v"] >= minv and en_fa(p["tt"]) and filtro(p)]
        return [p["tt"] for p in sorted(L, key=lambda p: -ponderada(p["r"], p["v"], m))[:n]]

    # temas
    for k, (nombre, desc, pelis) in TEMAS.items():
        ids, no = [], []
        for t, y in pelis:
            tt = buscar(t, y)
            (ids.append(tt) if tt else no.append(f"{t} ({y})"))
        if no:
            print(f"  [{k}] sin encontrar: {', '.join(no)}")
        ids = sorted(dict.fromkeys(ids), key=lambda t: -ponderada(P[t]["r"], P[t]["v"], 15000))
        listas.append({"id": k, "nombre": nombre, "desc": desc, "grupo": "temas", "fuente": "Selección de Filora · orden por nota de IMDb", "items": ids})
    # géneros
    for k, nombre, desc, gs, minv in GENEROS:
        listas.append({"id": k, "nombre": nombre, "desc": desc, "grupo": "generos", "fuente": "IMDb · nota ponderada",
                       "items": top(lambda p, gs=gs: all(g in p["gi"] for g in gs), minv=minv)})
    # épocas
    for d in range(1920, (hoy // 10) * 10 + 1, 10):
        if d == 1930:
            continue
        if d == 1920:
            filtro, nombre = (lambda p: p["a"] < 1940), "Lo mejor del cine mudo y los años 30"
        else:
            filtro, nombre = (lambda p, d=d: d <= p["a"] < d + 10), f"Lo mejor de los años {str(d)[2:]}" if d < 2000 else f"Lo mejor de {d}–{min(d + 9, hoy)}"
        listas.append({"id": f"d{d}", "nombre": nombre, "desc": "Las películas mejor valoradas de la década.", "grupo": "epocas",
                       "fuente": "IMDb · nota ponderada", "items": top(filtro, m=15000)})
    for y in (hoy, hoy - 1, hoy - 2):
        L = top(lambda p, y=y: p["a"] == y, n=40, m=8000)
        if len(L) >= 10:
            listas.append({"id": f"a{y}", "nombre": f"Lo mejor de {y}", "desc": f"Las películas de {y} mejor valoradas hasta ahora.", "grupo": "epocas",
                           "fuente": "IMDb · nota ponderada", "items": L})
    # especiales
    listas.append({"id": "joyas", "nombre": "Joyas ocultas", "desc": "Notas altísimas y pocos votos: las grandes que casi nadie ha visto.", "grupo": "especiales",
                   "fuente": "IMDb · ≥7,6 y menos de 40.000 votos", "items": [p["tt"] for p in sorted((p for p in P.values() if MIN_VOTOS <= p["v"] < 40000 and p["r"] >= 7.6 and "Documentary" not in p["gi"]), key=lambda p: -p["r"]) if en_fa(p["tt"])][:50]})
    listas.append({"id": "clasicos", "nombre": "Clásicos imprescindibles", "desc": "Antes de 1970: las que hay que ver al menos una vez.", "grupo": "especiales",
                   "fuente": "IMDb · nota ponderada", "items": top(lambda p: p["a"] < 1970, m=30000)})
    listas.append({"id": "cortas", "nombre": "Cortas y buenas", "desc": "Menos de hora y media y nota alta: para cuando hay poco tiempo.", "grupo": "especiales",
                   "fuente": "IMDb · ≤ 95 min", "items": top(lambda p: p["m"] and p["m"] <= 95 and "Documentary" not in p["gi"])})
    listas.append({"id": "epicas", "nombre": "Grandes epopeyas", "desc": "Casi tres horas o más que se pasan volando.", "grupo": "especiales",
                   "fuente": "IMDb · ≥ 165 min", "items": top(lambda p: p["m"] and p["m"] >= 165)})
    listas.append({"id": "siglo21", "nombre": "Las más vistas del siglo XXI", "desc": "Las películas más votadas desde el año 2000.", "grupo": "especiales",
                   "fuente": "IMDb · más votos", "items": [p["tt"] for p in sorted((p for p in P.values() if p["a"] >= 2000 and en_fa(p["tt"])), key=lambda p: -p["v"])[:50]]})

    # países
    for k, nombre, desc, q in PAISES:
        L = [t for t in cand if q in (W.get(t) or ["", [], []])[2] and en_fa(t)]
        L = sorted(L, key=lambda t: -ponderada(P[t]["r"], P[t]["v"], 10000))[:50]
        listas.append({"id": k, "nombre": nombre, "desc": desc, "grupo": "paises", "fuente": "IMDb y Wikidata · nota ponderada", "items": L})

    # directores (dirección de las que salen en alguna lista)
    usados = {t for L in listas for t in L["items"]}
    print("Dirección…")
    dirs = {}
    with bajar("title.crew.tsv.gz", a.datos) as f:
        next(f)
        for l in f:
            c = l.split("\t", 2)
            if c[0] in usados and c[1] != "\\N":
                dirs[c[0]] = c[1].split(",")[:2]
    falta_n = {n for v in dirs.values() for n in v}
    nombres = {}
    with bajar("name.basics.tsv.gz", a.datos) as f:
        next(f)
        for l in f:
            c = l.split("\t", 2)
            if c[0] in falta_n:
                nombres[c[0]] = c[1]
    print("Títulos en España…")
    es = {}
    with bajar("title.akas.tsv.gz", a.datos) as f:
        next(f)
        for l in f:
            c = l.split("\t", 7)
            if c[0] in usados and c[3] == "ES" and c[4] in ("\\N", "es") and "alternative" not in c[6] and "working" not in c[6]:
                prio = 0 if c[5] == "imdbDisplay" else 1
                if c[0] not in es or prio < es[c[0]][0]:
                    es[c[0]] = (prio, c[2])
    pelis = {}
    for t in sorted(usados):
        p, w = P[t], W.get(t) or ["", [], [], "", ""]
        titulo = (es.get(t) or (0, ""))[1] or w[0] or p["o"]
        x = {"t": titulo, "a": p["a"], "r": p["r"], "v": p["v"]}
        if titulo != p["o"]:
            x["o"] = p["o"]
        d = ", ".join(nombres[n] for n in dirs.get(t, []) if n in nombres)
        if d:
            x["d"] = d
        if p["m"]:
            x["m"] = p["m"]
        g = list(dict.fromkeys(GEN[g] for g in p["gi"] if g in GEN))[:3]
        if g:
            x["g"] = g
        if w[1]:
            x["p"] = w[1][0]
        if w[3]:
            x["fa"] = w[3]
        if w[4]:
            x["q"] = w[4]
        pelis[t] = x
    print("Carteles de IMDb…")
    C = carteles(sorted(pelis))
    for t, x in pelis.items():
        if C.get(t):
            x["c"] = C[t]
    out = {"actualizado": time.strftime("%Y-%m-%d"), "grupos": [{"id": k, "nombre": n} for k, n in GRUPOS],
           "listas": [L for L in listas if len(L["items"]) >= 8], "pelis": pelis}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Listo: {len(out['listas'])} listas, {len(pelis)} películas -> {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
