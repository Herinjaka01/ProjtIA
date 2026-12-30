// Responsable : Angelie
// Tests automatises du pipeline serveur pour les 11 localites, 3 cibles et garde-fous.

import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  ANNEE_COUPURE,
  ErreurNasaPower,
  NOMS_LOCALITES,
  calculerNormales,
  calculerSeuilsChaleur,
  extraireSeriesMensuelles,
  telechargerDonneesNasa,
  validerEntrees,
  type ObservationMensuelle,
} from "../lib/donnees.ts";
import { entrainerDepuisObservations, predire } from "../lib/modele.ts";

// Jeu synthetique reserve aux tests unitaires hors ligne, jamais servi par l'application.
function observationsTest(): ObservationMensuelle[] {
  const lignes: ObservationMensuelle[] = [];
  let graine = 12345;
  const alea = () => {
    graine = (graine * 1664525 + 1013904223) >>> 0;
    return graine / 4294967296;
  };

  for (const localite of NOMS_LOCALITES) {
    for (let annee = 2005; annee <= 2019; annee++) {
      for (let mois = 1; mois <= 12; mois++) {
        const saison = mois === 1 || mois === 2 || mois === 12 ? 35 : 8;
        lignes.push({
          localite,
          annee,
          mois,
          pluie_mm: Math.max(0, saison + (alea() - 0.5) * 40),
          temperature: 24 + (alea() - 0.5) * 8,
          humidite: 58 + (alea() - 0.5) * 30,
        });
      }
    }
  }
  return lignes;
}


test("refuse les entrees impossibles", () => {
  assert.throws(
    () =>
      validerEntrees({
        localite: "Toliara",
        mois: 1,
        pluie_m1: 20,
        pluie_m2: 20,
        pluie_m3: 20,
        temperature: 25,
        humidite: 150,
      }),
    /humidite/i
  );

  assert.throws(
    () =>
      validerEntrees({
        localite: "Toliara",
        mois: 1,
        pluie_m1: -10,
        pluie_m2: 20,
        pluie_m3: 20,
        temperature: 25,
        humidite: 60,
      }),
    /pluie/i
  );

  assert.throws(
    () =>
      validerEntrees({
        localite: "VilleInconnue",
        mois: 1,
        pluie_m1: 20,
        pluie_m2: 20,
        pluie_m3: 20,
        temperature: 25,
        humidite: 60,
      }),
    /Localite/i
  );

  assert.throws(
    () =>
      validerEntrees({
        localite: "Toliara",
        mois: 13,
        pluie_m1: 20,
        pluie_m2: 20,
        pluie_m3: 20,
        temperature: 25,
        humidite: 60,
      }),
    /Mois/i
  );
});


test("le fichier lib/donnees.ts de Herinjaka ne contient aucun accent", () => {
  const ts = fs.readFileSync("lib/donnees.ts", "utf8");
  assert.equal(/[^\x00-\x7F]/.test(ts), false);
});

test("normales et seuils de chaleur ignorent les annees apres 2014", () => {
  const obs = observationsTest();
  const normalesAvant = calculerNormales(obs, ANNEE_COUPURE);
  const chaleurAvant = calculerSeuilsChaleur(obs, ANNEE_COUPURE);
  const modifie = obs.map((o) =>
    o.annee > ANNEE_COUPURE ? { ...o, pluie_mm: 9999, temperature: 99 } : o
  );
  assert.deepEqual(normalesAvant, calculerNormales(modifie, ANNEE_COUPURE));
  assert.deepEqual(chaleurAvant, calculerSeuilsChaleur(modifie, ANNEE_COUPURE));
});

test("convertit PRECTOTCORR en mm/mois et ignore -999 et le mois 13", () => {
  const lignes = extraireSeriesMensuelles("Toliara", {
    properties: {
      parameter: {
        PRECTOTCORR: { "202001": 2.0, "202002": -999, "202013": 12.0 },
        T2M: { "202001": 28.0, "202002": 27.0, "202013": 26.0 },
        RH2M: { "202001": 70.0, "202002": 68.0, "202013": 65.0 },
      },
    },
  });
  assert.equal(lignes.length, 1);
  assert.equal(lignes[0].pluie_mm, 62);
});

test("leve une erreur claire si NASA POWER est injoignable", async () => {
  const fetchHorsLigne = async () => {
    throw new TypeError("fetch failed");
  };
  await assert.rejects(
    () => telechargerDonneesNasa({ fetchFn: fetchHorsLigne as typeof fetch }),
    (err: unknown) => err instanceof ErreurNasaPower && /NASA POWER/.test(err.message)
  );
});

test("les 11 localites et 12 mois repondent avec metriques globales et par localite", () => {
  assert.equal(NOMS_LOCALITES.length, 11);
  const paquet = entrainerDepuisObservations(observationsTest(), ANNEE_COUPURE);
  assert.deepEqual(Object.keys(paquet.cibles), ["deficit", "exces", "chaud"]);
  assert.equal(Object.keys(paquet.metriques_par_localite).length, 11);
  assert.equal(Object.keys(paquet.historique_par_localite).length, 11);

  for (const m of Object.values(paquet.metriques)) {
    assert.ok(m.roc.length >= 2);
    assert.equal(m.matrice.vp + m.matrice.fp + m.matrice.fn + m.matrice.vn, paquet.nb_test);
  }

  for (const localite of NOMS_LOCALITES) {
    assert.ok(paquet.historique_par_localite[localite].length > 0);
    for (let mois = 1; mois <= 12; mois++) {
      const res = predire(
        {
          localite,
          mois,
          pluie_m1: 30,
          pluie_m2: 25,
          pluie_m3: 20,
          temperature: 26,
          humidite: 60,
        },
        paquet
      );
      assert.ok(["Faible", "Modéré", "Élevé"].includes(res.risque));
      assert.ok(res.probabilite >= 0 && res.probabilite <= 1);
      assert.equal(res.pluie_saisie_mm, 30);
      assert.ok(res.normale_mois_actuel_mm !== null);
      assert.ok(res.exces_pluie.probabilite >= 0 && res.exces_pluie.probabilite <= 1);
      assert.ok(res.mois_chaud.probabilite >= 0 && res.mois_chaud.probabilite <= 1);
    }
  }
});

