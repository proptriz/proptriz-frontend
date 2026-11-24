import axiosClient from "@/config/client";
import logger from "../../logger.config.mjs"
import { PropertyType } from "@/types/property";
import { handleApiError } from "@/utils/errorHandler";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8002/api/v1";

const handleRequest = async (request: Promise<any>) => {
  try {
    const response = await request;
    logger.info("returned properties", response.data.properties)
    return response.data;
  } catch (error: any) {
    logger.error("API Error:", error.response?.data || error.message);
    return {
      success: false,
      message: error.response?.data?.message || "An error occurred. Please try again.",
      status: error.response?.status || 500,
    };
  }
};

const propertyService = {
  // Create Property
  createProperty: async (propertyData: any) => {
    return handleRequest(axiosClient.post(API_BASE_URL, propertyData));
  },

  // Fetch Single Property
  // getPropertyById: async (id: string) => {
  //   return handleRequest(axiosClient.get(`${API_BASE_URL}/property/${id}`));
  // },

  // Fetch All Properties with Filters
  getAllProperties: async (filters: any = {}, config?: { signal?: AbortSignal }) => {
    return handleRequest(axiosClient.get(`${API_BASE_URL}/property/all?${filters}`, config));
  },

  // Fetch All Properties with Filters
  getNearestProperties: async (propertyId: string) => {
    return handleRequest(axiosClient.get(`${API_BASE_URL}/property/nearest-prop?${propertyId}`));
  },

  // Update Property
  updateProperty: async (id: string, updates: any) => {
    return handleRequest(axiosClient.put(`${API_BASE_URL}/property/${id}`, updates));
  },

  // Delete Property
  deleteProperty: async (id: string) => {
    return handleRequest(axiosClient.delete(`${API_BASE_URL}/property/${id}`));
  },
};


export const createProperty = async (formData: FormData): Promise<PropertyType> => {
  // ✅ Log Property before sending
  logger.info("📦 FormData contents:");
  for (const [key, value] of formData) {
    logger.info(`${key}:`, value);
  }
  const response = await axiosClient.post("/property/add", formData);
  return response.data.property;
};

export const updateProperty = async (
  id: string,
  data: Partial<PropertyType> & { postcode_input?: string }
): Promise<PropertyType | undefined> => {
  try {
    logger.info("📦 FormData contents: ", {data});
    const response = await axiosClient.put(
      `${API_BASE_URL}/property/update/${id}`,
      data
    );
    const property = response.data;

    return {
    ...property,
    id: property._id,
    longitude: property.map_location?.coordinates[0],
    latitude: property.map_location?.coordinates[1]
  };
  } catch (error: any) {
    logger.error("❌ Error updating property:", error.response?.data || error);
    handleApiError(error, "Failed to update settings");
    return undefined;
  }
}

// export const updateProperty = async (propertyId: string, formData: FormData): Promise<PropertyType> => {
//   // ✅ Log Property before sending
//   console.log("📦 FormData contents:");
//   for (const [key, value] of formData) {
//     console.log(`${key}:`, value);
//   }
//   const response = await axiosClient.put(`/property/update/${propertyId}`, formData, {
//     headers: { "Content-Type": "multipart/form-data" },
//   });
//   return response.data;
// };

export const getPropertyById = async (propertyId: string): Promise<PropertyType | null> => {
  try {
    const response = await axiosClient.get(`/property/${propertyId}`);
    // logger.info(response.data);
    
    const property = response.data.property;
    // Owners who never saved a profile have no settings (null): the listing must still open.
    const userDetails = response.data.userDetails ?? {};

    return {
      ...property,
      id: property._id,
      user: {
        user_id: userDetails.user ?? property.user?._id,
        username: property.user?.username,
        image: userDetails.image,
        email: userDetails.email,
        user_type: userDetails.user_type,
        phone: userDetails.phone,
        brand: userDetails.brand,
        whatsapp: userDetails.whatsapp,
      },
      longitude: property.map_location?.coordinates[0] || 0.0,
      latitude: property.map_location?.coordinates[1] || 0.0,
    };
  } catch (error:any) {
    logger.error("error fetching property")
    return null
  }
};

export const getCollocatedProperties = async (propertyId: string): Promise<PropertyType[]> => {
  const response = await axiosClient.get(`/property/collocated-prop/${propertyId}`);
  logger.info(response.data);
  return response.data.properties;
};

export type CollocatedTier = "auto" | "area" | "district" | "subregion" | "region" | "distance";

/**
 * Listings near a property, with the tier they came from ("area" = same postcode area or
 * neighbourhood, "subregion" = same LGA, ...) and the tiers this listing supports.
 */
export const getCollocatedByTier = async (
  propertyId: string,
  tier: CollocatedTier = "auto"
): Promise<{ properties: PropertyType[]; match_tier: Exclude<CollocatedTier, "auto">; tiers: Exclude<CollocatedTier, "auto">[] }> => {
  try {
    const response = await axiosClient.get(`/property/collocated-prop/${propertyId}`, { params: { tier } });
    return {
      properties: response.data.properties ?? [],
      match_tier: response.data.match_tier ?? "distance",
      tiers: response.data.tiers ?? ["distance"],
    };
  } catch (error: any) {
    logger.error("error loading nearby properties");
    return { properties: [], match_tier: "distance", tiers: ["distance"] };
  }
};

export const getAllProperties = async (
  query: string,
  config?: { signal?: AbortSignal }
) => {
  try {
    if (!query) return;

    const response = await axiosClient.get(
      `/property/all?${query}`,
      { signal: config?.signal }
    );

    logger.info(response.data);

    return response.data;
  } catch (error: any) {
    logger.error("error loading available properties")
    return null
  }
  
};

export const getNearestProperties = async (
  query: string,
  config?: { signal?: AbortSignal }
) => {
  try {
    if (!query) return;

    const response = await axiosClient.get(
      `/property/user/nearest-prop?${query}`,
      { signal: config?.signal }
    );

    logger.info(response.data);
    return response.data;
  } catch (error: any) {
    logger.error("Error loading nearest properties");
    return null;
  }
};


export const getUserListedProp = async (
  params: {
    cursor?: string | null;
  },
  config?: { signal?: AbortSignal }
) => {
  try {
    const query = new URLSearchParams();

    if (params.cursor)
      query.set("cursor", params.cursor);

    const response = await axiosClient.get(
      `/property/user/listed?${query}`,
      { signal: config?.signal }
    );

    logger.info(response.data);

    return response.data.properties;
  } catch (error: any) {
    logger.error("error loading user properties")
    return null
  }
  
};

export const deleteUserProperty = async (propertyId: string) => {
  const response = await axiosClient.delete(`/property/delete/${propertyId}`);
  logger.info(response.data);
  return response.data
};

export const deletePropertyImage = async (property_id: string, image_url: string) => {
  const response = await axiosClient.post(`/property/image/delete`, {
    property_id, image_url
  });
  logger.info(response.data);
  return response.data;
};

export const updatePropertyImage = async (propertyId: string, image: File, imageIndex?: string): Promise<{success: boolean, image: string}> => {
  const formData = new FormData();
  formData.append("image", image);
  formData.append("property_id", propertyId);
  formData.append("image_index", imageIndex? imageIndex : "");

  const response = await axiosClient.put(
    `/property/image/update`,
    formData, {
    headers: { "Content-Type": "multipart/form-data" },
  }); 
  logger.info(`replace image response, ${response.data}`);
  return response.data;
};

export default propertyService;
