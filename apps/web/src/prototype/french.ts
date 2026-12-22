// PROTOTYPE, throwaway. A large course, with every card written out: what a year of French looks like.
type Pair = [string, string];
const words = (s: string): Pair[] =>
  s
    .trim()
    .split(/\s*;\s*/)
    .map((x) => x.split(/\s*=\s*/) as Pair);
const WHO = ['I', 'you (tu)', 'he', 'we', 'you (vous)', 'they'];
const SUBJECT = ['je', 'tu', 'il', 'nous', 'vous', 'ils'];
/** A verb's six forms. English gives “I” and “they” first, then “he”. */
const verb = (english: string, forms: string, he = `${english}s`): Pair[] =>
  forms.split(' ').map((f, i) => {
    const [base, third] = [english, he],
      said =
        english === 'be' ? ['am', 'are', 'is', 'are', 'are', 'are'][i]! : i === 2 ? third : base;
    const French = f.replace(/_/g, ' ');
    return [
      `${WHO[i]} ${said}`,
      `${i === 0 && /^[aeéhio]/.test(French) ? 'j’' : `${SUBJECT[i]} `}${French}`,
    ];
  });
const past = (list: string): Pair[] => words(list);

/** The last six have not been learnt yet. */
export const LEARNT = 22;
export const FRENCH: [string, Pair[]][] = [
  [
    'Greetings',
    words(
      `hello=bonjour; good evening=bonsoir; goodbye=au revoir; see you soon=à bientôt; see you tomorrow=à demain; please=s’il vous plaît; thank you=merci; you’re welcome=de rien; excuse me=excusez-moi; sorry=désolé; How are you? (formal)=Comment allez-vous ?; I’m very well=je vais très bien; What is your name? (informal)=Comment tu t’appelles ?; my name is=je m’appelle; nice to meet you=enchanté; good luck=bonne chance`,
    ),
  ],
  [
    'Numbers',
    words(
      `eleven=onze; twelve=douze; thirteen=treize; fourteen=quatorze; fifteen=quinze; sixteen=seize; seventeen=dix-sept; twenty=vingt; twenty-one=vingt et un; thirty=trente; forty=quarante; fifty=cinquante; sixty=soixante; seventy=soixante-dix; seventy-one=soixante et onze; eighty=quatre-vingts; eighty-one=quatre-vingt-un; ninety=quatre-vingt-dix; ninety-nine=quatre-vingt-dix-neuf; a hundred=cent; a thousand=mille`,
    ),
  ],
  [
    'Days, months and seasons',
    words(
      `Monday=lundi; Tuesday=mardi; Wednesday=mercredi; Thursday=jeudi; Friday=vendredi; Saturday=samedi; Sunday=dimanche; January=janvier; February=février; March=mars; April=avril; May=mai; June=juin; July=juillet; August=août; September=septembre; October=octobre; November=novembre; December=décembre; in spring=au printemps; in summer=en été; in autumn=en automne; in winter=en hiver`,
    ),
  ],
  [
    'Telling the time',
    words(
      `it is one o’clock=il est une heure; it is half past two=il est deux heures et demie; it is quarter past three=il est trois heures et quart; it is quarter to four=il est quatre heures moins le quart; it is midday=il est midi; it is midnight=il est minuit; early=tôt; late=tard; on time=à l’heure; yesterday=hier; today=aujourd’hui; tomorrow=demain; the day after tomorrow=après-demain; last week=la semaine dernière; next year=l’année prochaine`,
    ),
  ],
  [
    'Être and avoir',
    [
      ...verb('be', 'suis es est sommes êtes sont'),
      ...verb('have', 'ai as a avons avez ont', 'has'),
      ...words(
        `I am fifteen years old=j’ai quinze ans; I am hungry=j’ai faim; I am thirsty=j’ai soif; I am cold=j’ai froid`,
      ),
    ],
  ],
  [
    'Family',
    words(
      `my mother=ma mère; my father=mon père; my brother=mon frère; my sister=ma sœur; my parents=mes parents; my grandmother=ma grand-mère; my grandfather=mon grand-père; my aunt=ma tante; my uncle=mon oncle; my cousin (female)=ma cousine; the twins=les jumeaux; an only child (male)=un fils unique; the husband=le mari; the wife=la femme; older=plus âgé; younger=plus jeune; to get on well with=s’entendre bien avec; to argue=se disputer`,
    ),
  ],
  [
    'Describing people',
    words(
      `tall=grand; small=petit; young=jeune; old=vieux; pretty=joli; kind=gentil; funny=drôle; lazy=paresseux; hard-working=travailleur; shy=timide; annoying=agaçant; selfish=égoïste; generous=généreux; blond hair=les cheveux blonds; brown eyes=les yeux marron; curly=frisé; straight (hair)=raide; a beard=une barbe; glasses=des lunettes`,
    ),
  ],
  [
    'Regular -er verbs',
    [
      ...verb('speak', 'parle parles parle parlons parlez parlent'),
      ...verb('live', 'habite habites habite habitons habitez habitent'),
      ...words(
        `to listen to=écouter; to watch=regarder; to play=jouer; to find=trouver; to think=penser; to work=travailler; to give=donner; to eat=manger; to buy=acheter; to start=commencer`,
      ),
    ],
  ],
  [
    'Regular -ir and -re verbs',
    [
      ...verb('finish', 'finis finis finit finissons finissez finissent', 'finishes'),
      ...verb('sell', 'vends vends vend vendons vendez vendent'),
      ...words(
        `to choose=choisir; to succeed=réussir; to fill=remplir; to wait for=attendre; to answer=répondre à; to lose=perdre; to hear=entendre; to go down=descendre`,
      ),
    ],
  ],
  [
    'At home',
    words(
      `the house=la maison; the flat=l’appartement; the kitchen=la cuisine; the living room=le salon; the bedroom=la chambre; the bathroom=la salle de bains; the garden=le jardin; the garage=le garage; upstairs=en haut; downstairs=en bas; the ground floor=le rez-de-chaussée; the first floor=le premier étage; the stairs=l’escalier; the bed=le lit; the wardrobe=l’armoire; the desk=le bureau; the window=la fenêtre; the door=la porte`,
    ),
  ],
  [
    'Helping at home',
    words(
      `to do the washing-up=faire la vaisselle; to do the cooking=faire la cuisine; to do the shopping=faire les courses; to do the housework=faire le ménage; to do the washing=faire la lessive; to lay the table=mettre la table; to tidy my room=ranger ma chambre; to make my bed=faire mon lit; to walk the dog=promener le chien; to take out the bin=sortir la poubelle; to wash the car=laver la voiture; pocket money=l’argent de poche`,
    ),
  ],
  [
    'Aller and faire',
    [
      ...verb('go', 'vais vas va allons allez vont', 'goes'),
      ...verb('do', 'fais fais fait faisons faites font', 'does'),
      ...words(
        `I am going to eat=je vais manger; we are going to leave=nous allons partir; it is sunny=il fait beau; it is windy=il y a du vent; to go camping=faire du camping; to go swimming=faire de la natation`,
      ),
    ],
  ],
  [
    'Food and drink',
    words(
      `bread=le pain; butter=le beurre; cheese=le fromage; an egg=un œuf; ham=le jambon; chicken=le poulet; fish=le poisson; rice=le riz; vegetables=les légumes; potatoes=les pommes de terre; carrots=les carottes; mushrooms=les champignons; an apple=une pomme; a strawberry=une fraise; a pear=une poire; milk=le lait; water=l’eau; orange juice=le jus d’orange; breakfast=le petit-déjeuner; lunch=le déjeuner; dinner=le dîner`,
    ),
  ],
  [
    'At the restaurant',
    words(
      `the menu=la carte; the bill=l’addition; the waiter=le serveur; the starter=l’entrée; the main course=le plat principal; the dessert=le dessert; a knife=un couteau; a fork=une fourchette; a spoon=une cuillère; a glass=un verre; I would like=je voudrais; I will have the fish=je prends le poisson; the bill, please=l’addition, s’il vous plaît; it was delicious=c’était délicieux; I am allergic to nuts=je suis allergique aux noix`,
    ),
  ],
  [
    'School',
    words(
      `maths=les maths; science=les sciences; history=l’histoire; art=le dessin; PE=l’EPS; a lesson=un cours; homework=les devoirs; a mark=une note; break=la récréation; the canteen=la cantine; the library=la bibliothèque; the headteacher=le directeur; the timetable=l’emploi du temps; the rules=le règlement; to pass an exam=réussir un examen; to take an exam=passer un examen; to be strict=être sévère; compulsory=obligatoire`,
    ),
  ],
  [
    'Pouvoir, vouloir and devoir',
    [
      ...verb('can', 'peux peux peut pouvons pouvez peuvent', 'can'),
      ...verb('want', 'veux veux veut voulons voulez veulent'),
      ...verb('must', 'dois dois doit devons devez doivent', 'must'),
    ],
  ],
  [
    'Free time',
    words(
      `to go out=sortir; to read=lire; to dance=danser; to sing=chanter; to swim=nager; to go cycling=faire du vélo; to go for a walk=faire une promenade; to play the piano=jouer du piano; to play football=jouer au foot; a match=un match; a team=une équipe; a film=un film; the cinema=le cinéma; a book=un livre; a novel=un roman; a video game=un jeu vidéo; sometimes=parfois; often=souvent; never=ne … jamais`,
    ),
  ],
  [
    'Technology',
    words(
      `a computer=un ordinateur; a mobile=un portable; a screen=un écran; a website=un site web; the internet=Internet; to download=télécharger; to send=envoyer; to receive=recevoir; to share=partager; to chat online=tchater en ligne; social networks=les réseaux sociaux; a password=un mot de passe; a link=un lien; dangerous=dangereux; useful=utile; to spend time=passer du temps`,
    ),
  ],
  [
    'Perfect tense with avoir',
    past(
      `I ate=j’ai mangé; you spoke (tu)=tu as parlé; he finished=il a fini; we waited=nous avons attendu; you saw (vous)=vous avez vu; they took=ils ont pris; I did=j’ai fait; I read (past)=j’ai lu; I drank=j’ai bu; I had (past)=j’ai eu; I was (perfect)=j’ai été; I wrote=j’ai écrit; I put=j’ai mis; I said=j’ai dit; I received=j’ai reçu; I did not eat=je n’ai pas mangé`,
    ),
  ],
  [
    'Perfect tense with être',
    past(
      `I went (male)=je suis allé; I went (female)=je suis allée; he arrived=il est arrivé; she left=elle est partie; we came=nous sommes venus; they stayed=ils sont restés; he was born=il est né; she died=elle est morte; I got up (male)=je me suis levé; she fell=elle est tombée; he went out=il est sorti; they went home=ils sont rentrés; I went up (female)=je suis montée; he became=il est devenu`,
    ),
  ],
  [
    'Holidays',
    words(
      `on holiday=en vacances; abroad=à l’étranger; by plane=en avion; by train=en train; by boat=en bateau; on foot=à pied; at the seaside=au bord de la mer; in the countryside=à la campagne; in the mountains=à la montagne; a campsite=un camping; a hotel=un hôtel; a suitcase=une valise; a passport=un passeport; to sunbathe=se bronzer; to visit monuments=visiter des monuments; to travel=voyager; the beach=la plage; a postcard=une carte postale`,
    ),
  ],
  [
    'In town',
    words(
      `the town centre=le centre-ville; the bakery=la boulangerie; the butcher’s=la boucherie; the chemist’s=la pharmacie; the bank=la banque; the post office=la poste; the station=la gare; the town hall=la mairie; the hospital=l’hôpital; the church=l’église; the museum=le musée; the market=le marché; the swimming pool=la piscine; the street=la rue; the bridge=le pont; a pedestrian zone=une zone piétonne`,
    ),
  ],
  [
    'Asking the way',
    words(
      `Where is the station?=Où est la gare ?; turn left=tournez à gauche; turn right=tournez à droite; go straight on=allez tout droit; take the first street=prenez la première rue; at the traffic lights=aux feux; at the roundabout=au rond-point; cross the bridge=traversez le pont; it is opposite the bank=c’est en face de la banque; next to=à côté de; behind=derrière; in front of=devant; between=entre; near=près de; far from=loin de`,
    ),
  ],
  [
    'The imperfect tense',
    past(
      `I was playing=je jouais; you were eating (tu)=tu mangeais; he was=il était; we were watching=nous regardions; you had (vous, ongoing)=vous aviez; they were doing=ils faisaient; there was=il y avait; it was hot=il faisait chaud; when I was little (male)=quand j’étais petit; I used to live=j’habitais; I used to go=j’allais; it was boring=c’était ennuyeux`,
    ),
  ],
  [
    'The environment',
    words(
      `pollution=la pollution; global warming=le réchauffement climatique; rubbish=les déchets; to recycle=recycler; to sort the rubbish=trier les déchets; to throw away=jeter; to protect=protéger; to waste water=gaspiller l’eau; to save energy=économiser l’énergie; a plastic bag=un sac en plastique; public transport=les transports en commun; to turn off the light=éteindre la lumière; the ozone layer=la couche d’ozone; a flood=une inondation; drought=la sécheresse`,
    ),
  ],
  [
    'Work and careers',
    words(
      `a job=un emploi; a part-time job=un petit boulot; a nurse (female)=une infirmière; a doctor=un médecin; a lawyer=un avocat; a builder=un maçon; an engineer=un ingénieur; a salary=un salaire; a boss=un patron; well paid=bien payé; to earn=gagner; unemployed=au chômage; an apprenticeship=un apprentissage; a work placement=un stage; to apply for a job=poser sa candidature`,
    ),
  ],
  [
    'The future tense',
    past(
      `I will be=je serai; you will have (tu)=tu auras; he will go=il ira; we will do=nous ferons; you will be able to (vous)=vous pourrez; they will come=ils viendront; I will see=je verrai; I will play=je jouerai; I will finish=je finirai; I will have to=je devrai; it will be necessary to=il faudra; when I am older=quand je serai plus âgé`,
    ),
  ],
  [
    'Health',
    words(
      `the head=la tête; the arm=le bras; the leg=la jambe; the hand=la main; the foot=le pied; the back=le dos; the stomach=le ventre; the throat=la gorge; I have a headache=j’ai mal à la tête; I have a sore throat=j’ai mal à la gorge; I have a cold=je suis enrhumé; to be ill=être malade; to feel better=se sentir mieux; healthy=sain; to smoke=fumer; to stay in shape=garder la forme; to sleep=dormir`,
    ),
  ],
];
/** How many cards have been learnt. */
export const KNOWN = FRENCH.slice(0, LEARNT).reduce((n, [, list]) => n + list.length, 0);
