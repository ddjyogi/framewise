import { PrismaClient } from "@prisma/client";
import { filmCreateInput, filmUpdateInput } from "../src/lib/film";
const db=new PrismaClient();
const movies=[
 {slug:"arrival-2016",title:"Arrival",releaseYear:2016,director:"Denis Villeneuve",genres:["Science Fiction","Drama"],synopsis:"A linguist works to communicate with visitors from another world."},
 {slug:"moonlight-2016",title:"Moonlight",releaseYear:2016,director:"Barry Jenkins",genres:["Drama"],synopsis:"A young man navigates identity, connection, and growing up in Miami."},
 {slug:"parasite-2019",title:"Parasite",releaseYear:2019,director:"Bong Joon Ho",genres:["Thriller","Drama"],synopsis:"Two families from very different circumstances become unexpectedly intertwined."},
 {slug:"interstellar-2014",title:"Interstellar",releaseYear:2014,director:"Christopher Nolan",genres:["Science Fiction","Adventure"],synopsis:"Explorers travel beyond Earth in search of a future for humanity."},
 {slug:"the-grand-budapest-hotel-2014",title:"The Grand Budapest Hotel",releaseYear:2014,director:"Wes Anderson",genres:["Comedy","Drama"],synopsis:"A concierge and his lobby boy become entangled in a mysterious inheritance."},
 {slug:"spirited-away-2001",title:"Spirited Away",releaseYear:2001,director:"Hayao Miyazaki",genres:["Animation","Fantasy"],synopsis:"A young girl enters a mysterious world of spirits and must find her way home."}
];
// Each film is a shared Work plus its FilmDetails (see src/lib/film.ts).
async function main(){for(const {slug,...m} of movies)await db.work.upsert({where:{slug},update:filmUpdateInput(m),create:filmCreateInput(slug,m)});console.log(`Seeded ${movies.length} sample movies`)}
main().finally(()=>db.$disconnect());
