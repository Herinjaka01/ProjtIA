// Responsable : Angelie
// Tests automatises du module cyclonique IBTrACS SI.

import assert from "node:assert/strict";
import test from "node:test";
import {
  ErreurIbtracs,
  construireJeuCyclone,
  entrainerCycloneDepuisPoints,
  parserCsvIbtracs,
  predireCyclone,
  telechargerIbtracs,
  validerEntreesCyclone,
  type PointCyclone,
} from "../lib/cyclone.ts";

function csvIbtracsExemple(): string {
  return [
    "SID,ISO_TIME,LAT,LON,WMO_WIND,USA_WIND,REU_WIND",
    " , ,degrees_north,degrees_east,kts,kts,kts",
    "2010001S15055,2010-01-10 00:00:00,-22.0,47.0,40, , ",
    "2010001S15055,2010-01-10 03:00:00,-22.2,46.5,45, , ",
    "2010001S15055,2010-01-10 06:00:00,-22.5,46.0, ,50, ",
    "2010001S15055,2010-01-10 12:00:00,-23.0,45.0, , , ",
    "2010001S15055,2010-01-10 18:00:00,-23.2,44.2, , ,55",
    "1979001S15055,1979-01-10 00:00:00,-22.0,47.0,40,40,40",
    "2010002S15095,2010-01-10 00:00:00,-22.0,95.0,40,40,40",
  ].join("\n");
}

function pointsSynthetiques(): PointCyclone[] {
  const pts: PointCyclone[] = [];
  for (const annee of [2005, 2006, 2007, 2008, 2010, 2011, 2012, 2013, 2016, 2017, 2018, 2019]) {
    const proche = annee % 2 === 0;
    const sid = `${annee}001S20050`;
    for (let step = 0; step < 16; step++) {
      const ts = Math.floor(Date.UTC(annee, 1, 1 + Math.floor(step / 4), (step % 4) * 6) / 1000);
      pts.push({
        sid,
        ts,
        annee,
        mois: 2,
        lat: (proche ? -23.0 : -14.0) - step * 0.1,
        lon: 49.0 - step * 0.45,
        vent_kt: proche ? 55 : 35,
      });
    }
  }
  return pts;
}

test("parse IBTrACS ignore la ligne d'unites, les heures non synoptiques et hors 30-90E", () => {
  const { points, ventManquant } = parserCsvIbtracs(csvIbtracsExemple());
  assert.equal(points.length, 3);
  assert.equal(ventManquant, 1);
  assert.equal(points[1].vent_kt, 50);
  assert.equal(points[2].vent_kt, 55);
});

test("refuse les positions et vents cycloniques impossibles", () => {
  assert.throws(
    () =>
      validerEntreesCyclone({
        ville: "Toliara",
        mois: 2,
        lat: 120,
        lon: 46,
        lat_12h: -20,
        lon_12h: 47,
        vent_kmh: 100,
      }),
    /latitude/i
  );
  assert.throws(
    () =>
      validerEntreesCyclone({
        ville: "Toliara",
        mois: 2,
        lat: -20,
        lon: 250,
        lat_12h: -20,
        lon_12h: 47,
        vent_kmh: 100,
      }),
    /longitude/i
  );
  assert.throws(
    () =>
      validerEntreesCyclone({
        ville: "Toliara",
        mois: 2,
        lat: -20,
        lon: 46,
        lat_12h: -20,
        lon_12h: 47,
        vent_kmh: -10,
      }),
    /vent/i
  );
  assert.throws(
    () =>
      validerEntreesCyclone({
        ville: "Toliara",
        mois: 2,
        lat: -20,
        lon: 46,
        lat_12h: -20,
        lon_12h: 47,
        vent_kmh: 450,
      }),
    /vent/i
  );
});

test("erreur claire si NOAA IBTrACS est injoignable", async () => {
  const horsLigne = async () => {
    throw new TypeError("fetch failed");
  };
  await assert.rejects(
    () => telechargerIbtracs({ fetchFn: horsLigne as typeof fetch }),
    (err: unknown) => err instanceof ErreurIbtracs && /IBTrACS/.test(err.message)
  );
});

test("aucun cyclone partage entre train et test et prediction coherente", () => {
  const pts = pointsSynthetiques();
  const jeu = construireJeuCyclone(pts);
  const sidsTrain = new Set(jeu.filter((r) => r.annee_sid <= 2014).map((r) => r.sid));
  const sidsTest = new Set(jeu.filter((r) => r.annee_sid > 2014).map((r) => r.sid));
  assert.ok(sidsTrain.size > 0 && sidsTest.size > 0);
  for (const sid of sidsTrain) assert.equal(sidsTest.has(sid), false);

  const paquet = entrainerCycloneDepuisPoints(pts, 0);
  assert.deepEqual(Object.keys(paquet.metriques), [
    "Prolongation en ligne droite",
    "Régression logistique",
    "Random Forest",
  ]);
  assert.ok(paquet.selection_validation);
  const res = predireCyclone(
    {
      ville: "Toliara",
      mois: 2,
      lat: -23.0,
      lon: 46.0,
      lat_12h: -22.5,
      lon_12h: 47.2,
      vent_kmh: 111.12,
    },
    paquet
  );
  assert.ok(Math.abs(res.vent_kt - 60) < 0.05);
  if (res.type_resultat === "ligne_droite") {
    assert.ok(["Passage probable", "Passage peu probable"].includes(res.libelle));
    assert.equal(res.probabilite, null);
  } else {
    assert.ok(res.risque && ["Faible", "Modéré", "Élevé"].includes(res.risque));
    assert.ok(res.probabilite !== null && res.probabilite >= 0 && res.probabilite <= 1);
  }
});
