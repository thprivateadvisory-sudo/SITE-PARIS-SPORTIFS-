// Une seule source pour les prix, le contenu des formules et l'identité du vendeur.
// Lue par l'application, la page de présentation, les pages légales et le paiement.

// Interrupteur de lancement : tant qu'il est à false, personne ne peut payer.
export const OUVERT = false;

// À remplir avant l'ouverture (obligatoire en France). Le paiement reste fermé tant qu'une ligne est vide.
export const EDITEUR = {
  nom: "",        // nom et prénom, ou nom de la société
  statut: "",     // par exemple : Entrepreneur individuel
  adresse: "",
  siret: "",
  email: "",      // adresse lue par les abonnés en cas de question
  telephone: "",
  tva: "",        // par exemple : TVA non applicable, art. 293 B du CGI
  mediateur: "",  // nom et site du médiateur de la consommation choisi
};

export const PLANS = [
  { id: "decouverte", n: 0, nom: "Découverte", prix: 0, pour: "Pour voir comment Flair travaille",
    inclus: ["Un choix du jour, avec ses vraies chances", "La cote minimum à exiger sur ce choix", "Le carnet de paris et les limites de perte", "Tous les résultats passés, pertes comprises"] },
  { id: "essentiel", n: 1, nom: "Essentiel", prix: 499, pour: "Pour parier sur le sport en connaissance de cause",
    inclus: ["Tous les choix du jour, jusqu'à trois", "Tous les matchs suivis, avec leurs chances", "La cote minimum et la mise maximum de chaque choix", "L'analyse de chaque match et les cotes comparées"] },
  { id: "plus", n: 2, nom: "Plus", prix: 999, pour: "Pour ceux qui jouent des combinés", phare: true,
    inclus: ["Tout Essentiel", "Les combinés du jour, quatre niveaux de cote", "La vraie chance de chaque combiné", "« Je le joue ? » : ton pari vérifié avant de miser"] },
  { id: "integral", n: 3, nom: "Intégral", prix: 1499, pour: "Pour le sport et les courses",
    inclus: ["Tout Plus", "Le Quinté+ du jour, analysé cheval par cheval", "Toutes les courses du programme", "Ce que chaque pari hippique rend vraiment"] },
];

export const euros = c => (c / 100).toFixed(2).replace(".", ",") + "\u00a0€";
export const complet = () => Object.values(EDITEUR).every(v => v.trim());
