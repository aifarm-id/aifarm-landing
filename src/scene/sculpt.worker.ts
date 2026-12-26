import { animalBuffers, buildAnimal, type AnimalSpec } from "./anatomy"

const scope = self as unknown as {
  onmessage: (event: MessageEvent<AnimalSpec>) => void
  postMessage: (message: unknown, transfer: Transferable[]) => void
}

scope.onmessage = (event) => {
  const mesh = buildAnimal(event.data)
  scope.postMessage(mesh, animalBuffers(mesh))
}
