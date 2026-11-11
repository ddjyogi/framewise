import { PrismaClient } from "@prisma/client";
const db=new PrismaClient();
const movies=[
 {slug:"arrival-2016",title:"Arrival",releaseYear:2016,director:"Denis Villeneuve",genres:["Science Fiction","Drama"],synopsis:"A linguist works to communicate with visitors from another world."},
 {slug:"moonlight-2016",title:"Moonlight",releaseYear:2016,director:"Barry Jenkins",genres:["Drama"],synopsis:"A young man navigates identity, connection, and growing up in Miami."},
 {slug:"parasite-2019",title:"Parasite",releaseYear:2019,director:"Bong Joon Ho",genres:["Thriller","Drama"],synopsis:"Two families from very different circumstances become unexpectedly intertwined."},
 {slug:"interstellar-2014",title:"Interstellar",releaseYear:2014,director:"Christopher Nolan",genres:["Science Fiction","Adventure"],synopsis:"Explorers travel beyond Earth in search of a future for humanity."},
 {slug:"the-grand-budapest-hotel-2014",title:"The Grand Budapest Hotel",releaseYear:2014,director:"Wes Anderson",genres:["Comedy","Drama"],synopsis:"A concierge and his lobby boy become entangled in a mysterious inheritance."},
 {slug:"spirited-away-2001",title:"Spirited Away",releaseYear:2001,director:"Hayao Miyazaki",genres:["Animation","Fantasy"],synopsis:"A young girl enters a mysterious world of spirits and must find her way home."}
];
async function main(){for(const m of movies)await db.movie.upsert({where:{slug:m.slug},update:m,create:m});console.log(`Seeded ${movies.length} sample movies`)}
main().finally(()=>db.$disconnect());
