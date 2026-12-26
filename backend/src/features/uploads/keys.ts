/** Where each version of an image lives in the private bucket. */
export const keys = {
  quarantine: (id: string) => `quarantine/${id}`,
  clean: (id: string) => `processed/${id}.webp`,
  thumbnail: (id: string) => `thumbs/${id}.webp`,
};
