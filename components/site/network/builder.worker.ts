import { buildFormation, type BuiltName } from "./formations";
import { buildTitle, type TitleBlock } from "./lettering";
import { buildPortrait, type Photo } from "./portrait";

// Construit les formations, le titre et le portrait à côté du fil principal :
// la page reste fluide pendant que le réseau se prépare. Reçoit les noms, dans
// l'ordre voulu, ou les blocs du titre, ou la photo.

export type Order = BuiltName[] | { title: TitleBlock[] } | { photo: Photo };

self.onmessage = (event: MessageEvent<Order>) => {
  if ("title" in event.data) self.postMessage(buildTitle(event.data.title));
  else if ("photo" in event.data) self.postMessage(buildPortrait(event.data.photo));
  else {
    for (const name of event.data) {
      const network = buildFormation(name);
      const buffers = [network.places.buffer, network.traits.buffer, network.edges.buffer, network.bends.buffer] as ArrayBuffer[];
      self.postMessage({ name, network }, { transfer: buffers });
    }
  }
};
