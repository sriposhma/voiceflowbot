// // src/services/voiceflowService.js
// import axios from 'axios';
// import { VOICEFLOW_CONFIG } from '../config/voiceflow';

// // Create axios instance with base configuration
// const voiceflowAPI = axios.create({
//   baseURL: 'https://general-runtime.voiceflow.com',
//   headers: {
//     'Authorization': VOICEFLOW_CONFIG.API_KEY,
//     'Content-Type': 'application/json',
//   },
//   timeout: 10000, // 10 second timeout
// });

// class VoiceflowService {
//   // Generate unique user ID for each session
//   generateUserId() {
//     return 'user-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
//   }

//   // Main interaction method
//   async interact(userId, request) {
//     try {
//       console.log('Sending to Voiceflow:', { userId, request });
      
//       const response = await voiceflowAPI.post(`/state/user/${userId}/interact`, request, {
//         params: {
//           versionID: VOICEFLOW_CONFIG.VERSION_ID,
//         },
//       });

//       console.log('Voiceflow response:', response.data);
//       return response.data;
//     } catch (error) {
//       console.error('Voiceflow API error:', {
//         status: error.response?.status,
//         data: error.response?.data,
//         message: error.message
//       });
      
//       // Throw a more user-friendly error
//       throw new Error('Failed to connect to chatbot. Please check your connection and try again.');
//     }
//   }

//   // Send text message to chatbot
//   async sendMessage(userId, message) {
//     return this.interact(userId, {
//       action: {
//         type: 'text',
//         payload: message,
//       },
//     });
//   }

//   // Start conversation
//   async initConversation(userId) {
//     return this.interact(userId, {
//       action: {
//         type: 'launch',
//       },
//     });
//   }
// }

// // Export a singleton instance
// export const voiceflowService = new VoiceflowService();
// export default voiceflowService;
// src/services/voiceflowService.js
import axios from 'axios';
import { VOICEFLOW_CONFIG } from '../config/voiceflow';

class VoiceflowService {
  constructor() {
    this.api = axios.create({
      baseURL: 'https://general-runtime.voiceflow.com',
      timeout: 30000,
      headers: {
        'Authorization': VOICEFLOW_CONFIG.API_KEY,
        'Content-Type': 'application/json',
      },
    });

    // Add request interceptor for debugging
    this.api.interceptors.request.use(
      (config) => {
        console.log('🚀 Voiceflow Request:', {
          url: config.url,
          method: config.method,
          versionID: VOICEFLOW_CONFIG.VERSION_ID,
          hasApiKey: !!VOICEFLOW_CONFIG.API_KEY,
          hasVersionId: !!VOICEFLOW_CONFIG.VERSION_ID,
        });
        return config;
      },
      (error) => {
        console.log('❌ Request error:', error);
        return Promise.reject(error);
      }
    );

    // Add response interceptor for debugging
    this.api.interceptors.response.use(
      (response) => {
        console.log('✅ Voiceflow Response Success:', response.status);
        return response;
      },
      (error) => {
        console.log('❌ Voiceflow Response Error:', {
          message: error.message,
          status: error.response?.status,
          statusText: error.response?.statusText,
          data: error.response?.data,
        });
        return Promise.reject(error);
      }
    );
  }

  // Generate unique user ID for each session
  generateUserId() {
    return 'user-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
  }

  // Main interaction method
  async interact(userId, request) {
    try {
      console.log('📤 Sending to Voiceflow:', { userId, request });
      
      const response = await this.api.post(`/state/user/${userId}/interact`, {
        action: request.action,
      }, {
        params: {
          versionID: VOICEFLOW_CONFIG.VERSION_ID,
        },
      });

      console.log('✅ Voiceflow interaction successful');
      return response.data;
    } catch (error) {
      console.error('❌ Voiceflow API error details:', {
        message: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
      });
      
      // Specific error handling
      if (error.response?.status === 500) {
        throw new Error('Voiceflow server error. Please check your API Key and Version ID are correct.');
      } else if (error.response?.status === 401) {
        throw new Error('Invalid API Key. Please check your Voiceflow API key.');
      } else if (error.response?.status === 404) {
        throw new Error('Project not found. Please check your Version ID.');
      } else if (error.response?.status === 400) {
        throw new Error('Bad request. Please check your request format.');
      } else if (!error.response) {
        throw new Error('Network error. Please check your internet connection.');
      } else {
        throw new Error(`Voiceflow API Error: ${error.response.status}`);
      }
    }
  }

  // Send text message to chatbot
  async sendMessage(userId, message) {
    return this.interact(userId, {
      action: {
        type: 'text',
        payload: message,
      },
    });
  }

  // Start conversation
  async initConversation(userId) {
    return this.interact(userId, {
      action: {
        type: 'launch',
      },
    });
  }
}

// Export a singleton instance
export const voiceflowService = new VoiceflowService();
export default voiceflowService;