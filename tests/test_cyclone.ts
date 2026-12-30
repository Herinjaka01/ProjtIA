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

