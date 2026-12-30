// Responsable : Herinjaka
// Page Prévision : formulaire, graphique annuel, court resullt et modale de retour.


import { useCallback, useState, type FormEvent } from "react";
import { fmt, type EtatServeur, type ResultatPrediction } from "../types.ts";
import { GraphiquePluieLocalite } from "./GraphiquesModeles.tsx";
import { ChampMesure, ModalRetour, SqueletteResultat, validerNombres, type EtatModalRetour } from "./RetourUtilisateur.tsx";

const nomMoisDecale = (liste: string[], mois: number, decalage: number) => {
  const i = (((mois - 1 + decalage) % 12) + 12) % 12;
  return liste[i] ?? `Mois ${i + 1}`;
};
const libellePluie = (nom: string) => {
  const m = nom.toLowerCase();
  return /^[aeiouyàâéèêîôù]/i.test(m) ? `Pluie d'${m}` : `Pluie de ${m}`;
};

export default function VuePrediction({ etat, ouvrirModeles }: { etat: EtatServeur; ouvrirModeles: () => void }) {
  const [localite, setLocalite] = useState(etat.localites[0] ?? "Toliara");
  const [mois, setMois] = useState(1);
  const [mesures, setMesures] = useState<Record<string, string>>({
    pluie_m1: "40", pluie_m2: "35", pluie_m3: "25", temperature: "26", humidite: "65",
  });
  const [chargement, setChargement] = useState(false);
  const [erreursChamps, setErreursChamps] = useState<Record<string, string>>({});
  const [modal, setModal] = useState<EtatModalRetour>(null);
  const [resultat, setResultat] = useState<ResultatPrediction | null>(null);
  const fermerModal = useCallback(() => setModal(null), []);

  const champs = [
    { cle: "pluie_m1", label: libellePluie(nomMoisDecale(etat.mois, mois, 0)), unite: "mm", min: etat.bornes.pluie_m1?.min ?? 0, max: etat.bornes.pluie_m1?.max ?? 2000 },
    { cle: "pluie_m2", label: libellePluie(nomMoisDecale(etat.mois, mois, -1)), unite: "mm", min: etat.bornes.pluie_m2?.min ?? 0, max: etat.bornes.pluie_m2?.max ?? 2000 },
    { cle: "pluie_m3", label: libellePluie(nomMoisDecale(etat.mois, mois, -2)), unite: "mm", min: etat.bornes.pluie_m3?.min ?? 0, max: etat.bornes.pluie_m3?.max ?? 2000 },
    { cle: "temperature", label: "Température", unite: "°C", min: etat.bornes.temperature?.min ?? -5, max: etat.bornes.temperature?.max ?? 55 },
    { cle: "humidite", label: "Humidité", unite: "%", min: etat.bornes.humidite?.min ?? 0, max: etat.bornes.humidite?.max ?? 100 },
  ];
