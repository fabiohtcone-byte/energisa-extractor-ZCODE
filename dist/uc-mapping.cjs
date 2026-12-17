"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/lib/uc-mapping.ts
var uc_mapping_exports = {};
__export(uc_mapping_exports, {
  UC_MAPPING_LIST: () => UC_MAPPING_LIST,
  canonicalUcKey: () => canonicalUcKey,
  findUcAntigaByNova: () => findUcAntigaByNova,
  mapUcIfAntiga: () => mapUcIfAntiga,
  normalizeUcDigits: () => normalizeUcDigits
});
module.exports = __toCommonJS(uc_mapping_exports);
var UC_MAPPING_LIST = [
  { ucNova: "8686104505", ucAntiga: "913618" },
  { ucNova: "8731204582", ucAntiga: "914924" },
  { ucNova: "69050604591", ucAntiga: "6956602" },
  { ucNova: "69088704556", ucAntiga: "6957790" },
  { ucNova: "90506404500", ucAntiga: "9093109" },
  { ucNova: "121027304590", ucAntiga: "12154059" },
  { ucNova: "121622404554", ucAntiga: "12216186" },
  { ucNova: "121697104507", ucAntiga: "12216224" },
  { ucNova: "131641604547", ucAntiga: "13213253" },
  { ucNova: "152229004502", ucAntiga: "15295109" },
  { ucNova: "161736304508", ucAntiga: "16238524" },
  { ucNova: "161794304583", ucAntiga: "16238540" },
  { ucNova: "181658004571", ucAntiga: "18245110" },
  { ucNova: "181665704532", ucAntiga: "18243096" },
  { ucNova: "181679704538", ucAntiga: "18245064" },
  { ucNova: "181687404576", ucAntiga: "18242952" },
  { ucNova: "181689004578", ucAntiga: "18245056" },
  { ucNova: "181689204559", ucAntiga: "18245102" },
  { ucNova: "181689304544", ucAntiga: "18245145" },
  { ucNova: "181701804526", ucAntiga: "18241611" },
  { ucNova: "181708704503", ucAntiga: "18245080" },
  { ucNova: "181726904577", ucAntiga: "18243088" },
  { ucNova: "181778104578", ucAntiga: "18245137" },
  { ucNova: "181795804507", ucAntiga: "18240038" },
  { ucNova: "181800704513", ucAntiga: "18256830" },
  { ucNova: "181818904527", ucAntiga: "18256805" },
  { ucNova: "181829004568", ucAntiga: "18256775" },
  { ucNova: "181843204507", ucAntiga: "18256821" },
  { ucNova: "181843304590", ucAntiga: "18256791" },
  { ucNova: "181851904547", ucAntiga: "18256767" },
  { ucNova: "181875104597", ucAntiga: "18256813" },
  { ucNova: "181938104504", ucAntiga: "18258948" },
  { ucNova: "181938204502", ucAntiga: "18258964" },
  { ucNova: "181968604586", ucAntiga: "18258972" },
  { ucNova: "225668104519", ucAntiga: "31383580" },
  { ucNova: "230238204504", ucAntiga: "31874142" },
  { ucNova: "250555304589", ucAntiga: "34070656" },
  { ucNova: "251208704592", ucAntiga: "34143416" },
  { ucNova: "270462504512", ucAntiga: "36228974" },
  { ucNova: "281313904539", ucAntiga: "37385704" },
  { ucNova: "281346204560", ucAntiga: "37389220" },
  { ucNova: "289185404560", ucAntiga: "38227711" },
  { ucNova: "296841404577", ucAntiga: "39038513" },
  { ucNova: "297355704587", ucAntiga: "39092674" },
  { ucNova: "306485604548", ucAntiga: "40054799" },
  { ucNova: "306485904514", ucAntiga: "40054829" },
  { ucNova: "306486304553", ucAntiga: "40054861" },
  { ucNova: "306487304535", ucAntiga: "40054969" },
  { ucNova: "306487704500", ucAntiga: "40055000" },
  { ucNova: "306489004522", ucAntiga: "40055132" },
  { ucNova: "306498904538", ucAntiga: "40056180" },
  { ucNova: "309109104501", ucAntiga: "40328554" },
  { ucNova: "315347704536", ucAntiga: "40967344" },
  { ucNova: "317925104572", ucAntiga: "41231490" },
  { ucNova: "321060404573", ucAntiga: "41554175" },
  { ucNova: "324421304598", ucAntiga: "41899040" },
  { ucNova: "324479304503", ucAntiga: "41904974" },
  { ucNova: "324480104564", ucAntiga: "41905059" },
  { ucNova: "327058904532", ucAntiga: "42169526" },
  { ucNova: "328122804557", ucAntiga: "42278937" },
  { ucNova: "328742604502", ucAntiga: "42342473" },
  { ucNova: "332850004548", ucAntiga: "42763630" },
  { ucNova: "342271904555", ucAntiga: "43729584" },
  { ucNova: "342889604599", ucAntiga: "43793045" },
  { ucNova: "354356304599", ucAntiga: "44997205" },
  { ucNova: "372525204509", ucAntiga: "46896678" },
  { ucNova: "373101604502", ucAntiga: "46957464" },
  { ucNova: "378290204549", ucAntiga: "47690909" },
  { ucNova: "379421404584", ucAntiga: "47824611" },
  { ucNova: "380532204577", ucAntiga: "47943920" },
  { ucNova: "181810504500", ucAntiga: "18256759" },
  { ucNova: "316499304514", ucAntiga: "41085337" }
];
function normalizeUcDigits(uc) {
  const digits = (uc || "").replace(/\D/g, "");
  return digits.replace(/^0+/, "") || digits;
}
var ANTIGA_TO_NOVA = /* @__PURE__ */ new Map();
var NOVA_TO_ANTIGA = /* @__PURE__ */ new Map();
for (const entry of UC_MAPPING_LIST) {
  ANTIGA_TO_NOVA.set(normalizeUcDigits(entry.ucAntiga), entry);
  NOVA_TO_ANTIGA.set(normalizeUcDigits(entry.ucNova), entry);
}
function mapUcIfAntiga(uc) {
  const key = normalizeUcDigits(uc);
  if (!key) return { uc: uc || "", ucAntiga: "", mapped: false };
  const hit = ANTIGA_TO_NOVA.get(key);
  if (hit) {
    return { uc: hit.ucNova, ucAntiga: hit.ucAntiga, mapped: true };
  }
  return { uc: uc || "", ucAntiga: "", mapped: false };
}
function findUcAntigaByNova(ucNova) {
  const key = normalizeUcDigits(ucNova);
  if (!key) return "";
  return NOVA_TO_ANTIGA.get(key)?.ucAntiga ?? "";
}
function canonicalUcKey(uc) {
  const key = normalizeUcDigits(uc);
  if (!key) return "";
  const hit = ANTIGA_TO_NOVA.get(key);
  return hit ? normalizeUcDigits(hit.ucNova) : key;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  UC_MAPPING_LIST,
  canonicalUcKey,
  findUcAntigaByNova,
  mapUcIfAntiga,
  normalizeUcDigits
});
