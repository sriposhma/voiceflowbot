import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  StatusBar,
  Image,
  Dimensions,
  Modal,
  ScrollView,
} from 'react-native';
import Voice from '@react-native-voice/voice';
import voiceflowService from '../services/voiceflowService';
import * as ImagePicker from 'react-native-image-picker';

const { width: screenWidth } = Dimensions.get('window');

const ChatBot = () => {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [userId, setUserId] = useState(null);
  const [showImageUpload, setShowImageUpload] = useState(false);
  const [uploadedImages, setUploadedImages] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [showOrdersModal, setShowOrdersModal] = useState(false);
  const [currentOrderContext, setCurrentOrderContext] = useState(null); // 'cancellation' or 'status'
  const flatListRef = useRef(null);

  // Mock recent orders data
  const mockOrders = [
    {
      id: 'ORD-12345',
      orderNumber: '12345',
      date: '2024-01-15',
      items: ['iPhone 15 Pro', 'AirPods Pro'],
      status: 'delivered',
      total: '$1499.00',
      trackingNumber: 'TRK78901234',
      estimatedDelivery: '2024-01-20',
      canCancel: false
    },
    {
      id: 'ORD-12346',
      orderNumber: '12346',
      date: '2024-01-12',
      items: ['MacBook Pro 16"', 'Magic Mouse'],
      status: 'shipped',
      total: '$2499.00',
      trackingNumber: 'TRK78901235',
      estimatedDelivery: '2024-01-18',
      canCancel: true
    },
    {
      id: 'ORD-12347',
      orderNumber: '12347',
      date: '2024-01-10',
      items: ['iPad Air', 'Apple Pencil'],
      status: 'processing',
      total: '$899.00',
      trackingNumber: 'TRK78901236',
      estimatedDelivery: '2024-01-25',
      canCancel: true
    }
  ];

  // Initialize when component mounts
  useEffect(() => {
    initializeChat();
    setupVoiceRecognition();
    setRecentOrders(mockOrders);
    
    return () => {
      Voice.destroy().then(Voice.removeAllListeners);
    };
  }, []);

  const setupVoiceRecognition = () => {
    Voice.onSpeechStart = () => {
      console.log('Speech started');
      setIsListening(true);
    };

    Voice.onSpeechEnd = () => {
      console.log('Speech ended');
      setIsListening(false);
    };

    Voice.onSpeechResults = (e) => {
      console.log('Speech results:', e.value);
      if (e.value && e.value.length > 0) {
        const spokenText = e.value[0];
        setInputText(spokenText);
        handleSendWithText(spokenText);
      }
    };

    Voice.onSpeechError = (e) => {
      console.log('Speech error:', e);
      setIsListening(false);
      if (e.error?.code !== '7') {
        Alert.alert('Speech Error', 'Could not understand speech. Please try again.');
      }
    };
  };

  const startListening = async () => {
    try {
      await Voice.start('en-US');
    } catch (error) {
      console.log('Error starting voice recognition:', error);
      Alert.alert('Error', 'Failed to start voice recognition. Please check microphone permissions.');
    }
  };

  const stopListening = async () => {
    try {
      await Voice.stop();
    } catch (error) {
      console.log('Error stopping voice recognition:', error);
    }
  };

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const initializeChat = async () => {
    try {
      setIsLoading(true);
      const newUserId = voiceflowService.generateUserId();
      setUserId(newUserId);
      
      console.log('Initializing chat with user ID:', newUserId);
      const response = await voiceflowService.initConversation(newUserId);
      processVoiceflowResponse(response);
      
    } catch (error) {
      console.error('Failed to initialize chat:', error);
      Alert.alert('Error', error.message);
      addMessage('Hello! I can help you with order status, cancellation, or any issues with your orders. How can I assist you today?', 'bot');
    } finally {
      setIsLoading(false);
    }
  };

  const processVoiceflowResponse = (response) => {
    if (!response || !Array.isArray(response)) {
      console.log('Unexpected response format:', response);
      return;
    }

    console.log('Voiceflow response:', JSON.stringify(response, null, 2));

    // Check for specific intents from Voiceflow
    let hasOrderIntent = false;
    let intentType = null;

    response.forEach(item => {
      // Detect order-related intents from Voiceflow
      if (item.type === 'speak' || item.type === 'text') {
        const message = item.payload?.message || item.payload?.text || '';
        const lowerMessage = message.toLowerCase();
        
        if (lowerMessage.includes('cancel') || lowerMessage.includes('cancellation')) {
          hasOrderIntent = true;
          intentType = 'cancellation';
          setCurrentOrderContext('cancellation');
        } else if (lowerMessage.includes('status') || lowerMessage.includes('track')) {
          hasOrderIntent = true;
          intentType = 'status';
          setCurrentOrderContext('status');
        } else if (lowerMessage.includes('damage') || lowerMessage.includes('broken') || lowerMessage.includes('upload')) {
          setTimeout(() => {
            showImageUploadOption();
          }, 1000);
        }
      }
    });

    // If Voiceflow detects order intent, show appropriate options
    if (hasOrderIntent) {
      setTimeout(() => {
        if (intentType === 'cancellation') {
          showRecentOrdersOption('cancellation');
        } else if (intentType === 'status') {
          showRecentOrdersOption('status');
        }
      }, 1500);
    }

    // Process all Voiceflow response items
    response.forEach(item => {
      switch (item.type) {
        case 'speak':
        case 'text':
          const message = item.payload?.message || item.payload?.text;
          if (message) {
            addMessage(message, 'bot');
          }
          break;

        case 'visual':
          if (item.payload?.image) {
            addImage(item.payload.image);
          }
          if (item.payload?.visualType === 'button' && item.payload.buttons) {
            addButtons(item.payload.buttons);
          } else if (item.payload?.cards) {
            item.payload.cards.forEach(card => {
              addCardMessage(card);
            });
          }
          break;

        case 'choice':
          if (item.payload?.buttons) {
            addButtons(item.payload.buttons);
          }
          break;

        default:
          console.log('Unhandled response type:', item.type);
          break;
      }
    });
  };

  const showImageUploadOption = () => {
    const uploadMessage = {
      id: 'upload-option-' + Date.now(),
      text: 'Please upload images of the damaged product to help us understand the issue better.',
      sender: 'bot',
      timestamp: new Date(),
      showUploadButton: true,
    };
    
    setMessages(prev => [...prev, uploadMessage]);
    setShowImageUpload(true);
  };

  const showRecentOrdersOption = (context) => {
    const messageText = context === 'cancellation' 
      ? 'Here are your recent orders. Which one would you like to cancel?'
      : 'Here are your recent orders. Which one would you like to check the status for?';
    
    const ordersMessage = {
      id: 'orders-option-' + Date.now(),
      text: messageText,
      sender: 'bot',
      timestamp: new Date(),
      showOrdersButton: true,
      orderContext: context,
    };
    
    setMessages(prev => [...prev, ordersMessage]);
    setCurrentOrderContext(context);
  };

  const handleImageUpload = () => {
    const options = {
      title: 'Select Damaged Product Image',
      storageOptions: {
        skipBackup: true,
        path: 'images',
      },
      maxWidth: 1000,
      maxHeight: 1000,
      quality: 0.8,
    };

    ImagePicker.launchImageLibrary(options, (response) => {
      if (response.didCancel) {
        console.log('User cancelled image picker');
      } else if (response.error) {
        console.log('ImagePicker Error: ', response.error);
        Alert.alert('Error', 'Failed to upload image. Please try again.');
      } else if (response.assets && response.assets.length > 0) {
        const uploadedImage = response.assets[0];
        setUploadedImages(prev => [...prev, uploadedImage]);
        
        // Add user message with uploaded image
        addMessage('I have uploaded an image of the damaged product', 'user', null, {
          src: uploadedImage.uri,
          title: 'Damaged Product',
          description: 'Uploaded by user'
        });

        // Send confirmation to Voiceflow
        setTimeout(() => {
          handleSendWithText('I have uploaded the image of the damaged product');
        }, 500);
        
        setShowImageUpload(false);
      }
    });
  };

  const handleOrderSelection = (order, context) => {
    let messageToSend = '';
    
    if (context === 'cancellation') {
      messageToSend = `I want to cancel order ${order.orderNumber}`;
      addMessage(`I want to cancel order ${order.orderNumber}`, 'user');
    } else if (context === 'status') {
      messageToSend = `What is the status of order ${order.orderNumber}`;
      addMessage(`Can you check the status of order ${order.orderNumber}?`, 'user');
      
      // Immediately show order status
      showOrderStatus(order);
    }

    // Send to Voiceflow
    setTimeout(() => {
      handleSendWithText(messageToSend);
    }, 500);
    
    setShowOrdersModal(false);
    setCurrentOrderContext(null);
  };

  const showOrderStatus = (order) => {
    const statusMessages = {
      'processing': 'Your order is being processed and will be shipped soon.',
      'shipped': `Your order has been shipped! Tracking number: ${order.trackingNumber}. Estimated delivery: ${order.estimatedDelivery}.`,
      'delivered': 'Your order has been delivered. Thank you for your purchase!',
      'cancelled': 'This order has been cancelled.',
    };

    const statusMessage = statusMessages[order.status] || 'We are checking your order status.';

    const statusCard = {
      id: 'status-' + Date.now(),
      text: `Order #${order.orderNumber} Status`,
      sender: 'bot',
      timestamp: new Date(),
      cardData: {
        title: `Order #${order.orderNumber}`,
        status: order.status,
        items: order.items,
        total: order.total,
        trackingNumber: order.trackingNumber,
        estimatedDelivery: order.estimatedDelivery,
        message: statusMessage
      },
    };

    setTimeout(() => {
      setMessages(prev => [...prev, statusCard]);
    }, 1000);
  };

  const addMessage = (text, sender, buttons = null, image = null, customData = null) => {
    const newMessage = {
      id: Date.now().toString() + Math.random().toString(36),
      text: text.toString(),
      sender: sender,
      timestamp: new Date(),
      buttons: buttons,
      image: image,
      showUploadButton: customData?.showUploadButton || false,
      showOrdersButton: customData?.showOrdersButton || false,
      orderContext: customData?.orderContext || null,
    };
    
    setMessages(prev => [...prev, newMessage]);
    
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const addImage = (imageData) => {
    if (!imageData) return;
    
    const imageMessage = {
      id: 'image-' + Date.now().toString() + Math.random().toString(36),
      text: '',
      sender: 'bot',
      timestamp: new Date(),
      image: imageData,
    };
    
    setMessages(prev => [...prev, imageMessage]);
    
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const addCardMessage = (card) => {
    if (!card) return;
    
    const cardMessage = {
      id: 'card-' + Date.now().toString() + Math.random().toString(36),
      text: card.title || card.description || '',
      sender: 'bot',
      timestamp: new Date(),
      image: card.image,
      buttons: card.buttons,
      cardData: card,
    };
    
    setMessages(prev => [...prev, cardMessage]);
    
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const addButtons = (buttons) => {
    if (!buttons || !Array.isArray(buttons)) return;
    
    const buttonMessage = {
      id: 'buttons-' + Date.now().toString() + Math.random().toString(36),
      text: '',
      sender: 'bot',
      timestamp: new Date(),
      buttons: buttons,
    };
    
    setMessages(prev => [...prev, buttonMessage]);
    
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const handleButtonPress = async (button) => {
    if (!userId || isLoading) return;

    try {
      addMessage(button.name || button.text || 'Selected option', 'user');
      setIsLoading(true);

      const response = await voiceflowService.interact(userId, {
        action: {
          type: 'text',
          payload: button.name || button.text || button.payload?.message || 'button',
        },
      });

      processVoiceflowResponse(response);
      
    } catch (error) {
      console.error('Error handling button press:', error);
      addMessage('Sorry, I encountered an error. Please try again.', 'bot');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendWithText = async (text = null) => {
    const messageToSend = text || inputText.trim();
    if (!messageToSend || isLoading || !userId) return;

    if (!text) {
      setInputText('');
    }
    
    addMessage(messageToSend, 'user');
    setIsLoading(true);

    try {
      const response = await voiceflowService.sendMessage(userId, messageToSend);
      processVoiceflowResponse(response);
      
    } catch (error) {
      console.error('Error sending message:', error);
      addMessage('Sorry, I encountered an error. Please try again.', 'bot');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = () => {
    handleSendWithText();
  };

  // Function to chunk buttons into groups of 2 for 2x2 layout
  const chunkButtons = (buttons, size = 2) => {
    const chunks = [];
    for (let i = 0; i < buttons.length; i += size) {
      chunks.push(buttons.slice(i, i + size));
    }
    return chunks;
  };

  const renderButtons = (buttons) => {
    if (!buttons || !Array.isArray(buttons)) return null;

    const buttonChunks = chunkButtons(buttons, 2);

    return (
      <View style={styles.buttonsContainer}>
        {buttonChunks.map((chunk, chunkIndex) => (
          <View key={chunkIndex} style={styles.buttonRow}>
            {chunk.map((button, buttonIndex) => (
              <TouchableOpacity
                key={buttonIndex}
                style={[
                  styles.button,
                  buttonIndex < chunk.length - 1 && styles.buttonSpacing
                ]}
                onPress={() => handleButtonPress(button)}
                disabled={isLoading}
              >
                <Text style={styles.buttonText} numberOfLines={2}>
                  {button.name || button.text || 'Button'}
                </Text>
              </TouchableOpacity>
            ))}
            {chunk.length < 2 && (
              <View style={[styles.button, styles.emptyButton]} />
            )}
          </View>
        ))}
      </View>
    );
  };

  const renderImage = (imageData) => {
    if (!imageData) return null;

    const imageUrl = imageData.src || imageData.url;
    if (!imageUrl) return null;

    return (
      <View style={styles.imageContainer}>
        <Image 
          source={{ uri: imageUrl }} 
          style={styles.image}
          resizeMode="contain"
          onError={(error) => console.log('Image loading error:', error)}
        />
        {imageData.title && (
          <Text style={styles.imageTitle}>{imageData.title}</Text>
        )}
        {imageData.description && (
          <Text style={styles.imageDescription}>{imageData.description}</Text>
        )}
      </View>
    );
  };

  const renderCard = (cardData) => {
    if (!cardData) return null;

    return (
      <View style={styles.cardContainer}>
        {cardData.image && renderImage(cardData.image)}
        <View style={styles.cardContent}>
          {cardData.title && (
            <Text style={styles.cardTitle}>{cardData.title}</Text>
          )}
          {cardData.description && (
            <Text style={styles.cardDescription}>{cardData.description}</Text>
          )}
          {cardData.details && (
            <View style={styles.cardDetails}>
              {Object.entries(cardData.details).map(([key, value], index) => (
                <Text key={index} style={styles.cardDetail}>
                  <Text style={styles.cardDetailLabel}>{key}: </Text>
                  {value}
                </Text>
              ))}
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderOrderStatusCard = (cardData) => {
    if (!cardData) return null;

    const statusColors = {
      'processing': '#FFA500',
      'shipped': '#007AFF',
      'delivered': '#28A745',
      'cancelled': '#DC3545'
    };

    return (
      <View style={styles.orderStatusCard}>
        <Text style={styles.orderStatusTitle}>{cardData.title}</Text>
        
        <View style={styles.statusBadge}>
          <Text style={[styles.statusText, { color: statusColors[cardData.status] || '#6C757D' }]}>
            {cardData.status?.toUpperCase()}
          </Text>
        </View>

        <View style={styles.orderDetails}>
          <Text style={styles.orderDetailItem}>
            <Text style={styles.detailLabel}>Items: </Text>
            {cardData.items?.join(', ')}
          </Text>
          <Text style={styles.orderDetailItem}>
            <Text style={styles.detailLabel}>Total: </Text>
            {cardData.total}
          </Text>
          {cardData.trackingNumber && (
            <Text style={styles.orderDetailItem}>
              <Text style={styles.detailLabel}>Tracking: </Text>
              {cardData.trackingNumber}
            </Text>
          )}
          {cardData.estimatedDelivery && (
            <Text style={styles.orderDetailItem}>
              <Text style={styles.detailLabel}>Est. Delivery: </Text>
              {cardData.estimatedDelivery}
            </Text>
          )}
        </View>

        {cardData.message && (
          <Text style={styles.statusMessage}>{cardData.message}</Text>
        )}
      </View>
    );
  };

  const renderUploadButton = () => (
    <View style={styles.uploadContainer}>
      <TouchableOpacity 
        style={styles.uploadButton}
        onPress={handleImageUpload}
      >
        <Text style={styles.uploadButtonText}>📷 Upload Damaged Product Image</Text>
      </TouchableOpacity>
    </View>
  );

  const renderOrdersButton = (context) => (
    <View style={styles.ordersContainer}>
      <TouchableOpacity 
        style={styles.ordersButton}
        onPress={() => setShowOrdersModal(true)}
      >
        <Text style={styles.ordersButtonText}>
          {context === 'cancellation' ? '📋 Select Order to Cancel' : '📋 Check Order Status'}
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderMessage = ({ item }) => (
    <View style={[
      styles.messageContainer,
      item.sender === 'user' ? styles.userContainer : styles.botContainer
    ]}>
      {/* Message Text */}
      {item.text ? (
        <View style={[
          styles.messageBubble,
          item.sender === 'user' ? styles.userBubble : styles.botBubble
        ]}>
          <Text style={[
            styles.messageText,
            item.sender === 'user' ? styles.userText : styles.botText
          ]}>
            {item.text}
          </Text>
        </View>
      ) : null}
      
      {/* Image */}
      {item.image && renderImage(item.image)}
      
      {/* Card */}
      {item.cardData && renderCard(item.cardData)}
      
      {/* Order Status Card */}
      {item.cardData && item.cardData.status && renderOrderStatusCard(item.cardData)}
      
      {/* Buttons */}
      {item.buttons && renderButtons(item.buttons)}
      
      {/* Upload Button */}
      {item.showUploadButton && renderUploadButton()}
      
      {/* Orders Button */}
      {item.showOrdersButton && renderOrdersButton(item.orderContext)}
      
      {/* Timestamp */}
      {item.text && (
        <Text style={styles.timestamp}>
          {item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </Text>
      )}
    </View>
  );

  const renderOrderItem = ({ item }) => (
    <TouchableOpacity 
      style={[
        styles.orderItem,
        (!item.canCancel && currentOrderContext === 'cancellation') && styles.orderItemDisabled
      ]}
      onPress={() => handleOrderSelection(item, currentOrderContext)}
      disabled={!item.canCancel && currentOrderContext === 'cancellation'}
    >
      <View style={styles.orderHeader}>
        <Text style={styles.orderId}>Order: #{item.orderNumber}</Text>
        <Text style={styles.orderDate}>{item.date}</Text>
      </View>
      <Text style={styles.orderItems}>{item.items.join(', ')}</Text>
      <View style={styles.orderFooter}>
        <Text style={styles.orderTotal}>{item.total}</Text>
        <Text style={[
          styles.orderStatus,
          item.status === 'delivered' && styles.orderStatusDelivered,
          item.status === 'shipped' && styles.orderStatusShipped,
          item.status === 'processing' && styles.orderStatusProcessing
        ]}>
          {item.status}
        </Text>
      </View>
      {!item.canCancel && currentOrderContext === 'cancellation' && (
        <Text style={styles.cancelNote}>Cannot cancel delivered order</Text>
      )}
    </TouchableOpacity>
  );

  const showMicButton = inputText.trim().length === 0;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Order Support</Text>
        <Text style={styles.headerSubtitle}>Powered by Voiceflow</Text>
      </View>

      {/* Listening Indicator */}
      {isListening && (
        <View style={styles.listeningIndicator}>
          <View style={styles.listeningContent}>
            <ActivityIndicator size="small" color="#007AFF" />
            <Text style={styles.listeningText}>Listening... Speak now</Text>
            <View style={styles.recordingPulse} />
          </View>
          <TouchableOpacity onPress={stopListening} style={styles.stopButton}>
            <Text style={styles.stopButtonText}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Messages List */}
      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={item => item.id}
        style={styles.messagesList}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateText}>Welcome to Order Support!</Text>
            <Text style={styles.emptyStateSubtext}>Ask about order status, cancellation, or issues</Text>
          </View>
        }
        ListFooterComponent={
          isLoading ? (
            <View style={styles.typingIndicator}>
              <ActivityIndicator size="small" color="#007AFF" />
              <Text style={styles.typingText}>Assistant is typing...</Text>
            </View>
          ) : null
        }
      />

      {/* Recent Orders Modal */}
      <Modal
        visible={showOrdersModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowOrdersModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {currentOrderContext === 'cancellation' ? 'Cancel Order' : 'Order Status'}
              </Text>
              <TouchableOpacity 
                onPress={() => setShowOrdersModal(false)}
                style={styles.closeButton}
              >
                <Text style={styles.closeButtonText}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>
              {currentOrderContext === 'cancellation' 
                ? 'Select an order to cancel:' 
                : 'Select an order to check status:'}
            </Text>
            <FlatList
              data={recentOrders}
              renderItem={renderOrderItem}
              keyExtractor={item => item.id}
              style={styles.ordersList}
              contentContainerStyle={styles.ordersContent}
            />
          </View>
        </View>
      </Modal>

      {/* Input Area */}
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.inputContainer}
      >
        <TextInput
          style={styles.textInput}
          value={inputText}
          onChangeText={setInputText}
          placeholder="Type a message..."
          placeholderTextColor="#999"
          multiline
          maxLength={500}
          editable={!isLoading && !!userId}
          onSubmitEditing={handleSend}
        />
        
        {showMicButton ? (
          <TouchableOpacity 
            style={[
              styles.micButton,
              isListening && styles.micButtonListening
            ]}
            onPress={toggleListening}
            disabled={isLoading}
          >
            <Text style={styles.micIcon}>🎤</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity 
            style={styles.sendButton}
            onPress={handleSend}
            disabled={isLoading}
          >
            <Text style={styles.sendButtonText}>➤</Text>
          </TouchableOpacity>
        )}
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    backgroundColor: '#F8F9FA',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E9ECEF',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#212529',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#6C757D',
    marginTop: 2,
  },
  listeningIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8F9FA',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E9ECEF',
  },
  listeningContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  listeningText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '500',
    marginLeft: 8,
  },
  recordingPulse: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF3B30',
    marginLeft: 8,
  },
  stopButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FF3B30',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stopButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  messagesList: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
  },
  messageContainer: {
    marginVertical: 4,
    maxWidth: '100%',
  },
  userContainer: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  botContainer: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  messageBubble: {
    padding: 12,
    borderRadius: 18,
    maxWidth: '80%',
    marginBottom: 4,
  },
  userBubble: {
    backgroundColor: '#007AFF',
  },
  botBubble: {
    backgroundColor: '#F1F3F4',
  },
  messageText: {
    fontSize: 16,
    lineHeight: 20,
  },
  userText: {
    color: '#FFFFFF',
  },
  botText: {
    color: '#333333',
  },
  timestamp: {
    fontSize: 11,
    color: '#999',
    marginTop: 4,
    marginHorizontal: 4,
  },
  // Order Status Card
  orderStatusCard: {
    maxWidth: '80%',
    marginVertical: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9ECEF',
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  orderStatusTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#212529',
    marginBottom: 12,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    marginBottom: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  orderDetails: {
    marginBottom: 12,
  },
  orderDetailItem: {
    fontSize: 14,
    color: '#495057',
    marginBottom: 4,
  },
  detailLabel: {
    fontWeight: '600',
    color: '#212529',
  },
  statusMessage: {
    fontSize: 14,
    color: '#28A745',
    fontStyle: 'italic',
    marginTop: 8,
  },
  // Upload Styles
  uploadContainer: {
    maxWidth: '80%',
    marginTop: 8,
  },
  uploadButton: {
    backgroundColor: '#28A745',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#28A745',
  },
  uploadButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  // Orders Styles
  ordersContainer: {
    maxWidth: '80%',
    marginTop: 8,
  },
  ordersButton: {
    backgroundColor: '#FFC107',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FFC107',
  },
  ordersButtonText: {
    color: '#212529',
    fontSize: 14,
    fontWeight: '600',
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E9ECEF',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#212529',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#6C757D',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  closeButton: {
    padding: 4,
  },
  closeButtonText: {
    fontSize: 18,
    color: '#6C757D',
    fontWeight: 'bold',
  },
  ordersList: {
    flex: 1,
  },
  ordersContent: {
    padding: 16,
  },
  orderItem: {
    backgroundColor: '#F8F9FA',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E9ECEF',
  },
  orderItemDisabled: {
    backgroundColor: '#F8F9FA',
    opacity: 0.6,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  orderId: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#212529',
  },
  orderDate: {
    fontSize: 14,
    color: '#6C757D',
  },
  orderItems: {
    fontSize: 14,
    color: '#495057',
    marginBottom: 8,
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderTotal: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#28A745',
  },
  orderStatus: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#6C757D',
    color: '#FFFFFF',
  },
  orderStatusDelivered: {
    backgroundColor: '#28A745',
  },
  orderStatusShipped: {
    backgroundColor: '#007AFF',
  },
  orderStatusProcessing: {
    backgroundColor: '#FFA500',
  },
  cancelNote: {
    fontSize: 12,
    color: '#DC3545',
    marginTop: 8,
    fontStyle: 'italic',
  },
  // Image Styles
  imageContainer: {
    maxWidth: '80%',
    marginVertical: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9ECEF',
    padding: 8,
  },
  image: {
    width: '100%',
    height: 200,
    borderRadius: 8,
  },
  imageTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 8,
    color: '#212529',
  },
  imageDescription: {
    fontSize: 14,
    color: '#6C757D',
    marginTop: 4,
  },
  // Card Styles
  cardContainer: {
    maxWidth: '80%',
    marginVertical: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9ECEF',
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  cardContent: {
    marginTop: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#212529',
    marginBottom: 4,
  },
  cardDescription: {
    fontSize: 14,
    color: '#6C757D',
    marginBottom: 8,
  },
  cardDetails: {
    backgroundColor: '#F8F9FA',
    padding: 8,
    borderRadius: 6,
  },
  cardDetail: {
    fontSize: 12,
    color: '#495057',
    marginBottom: 2,
  },
  cardDetailLabel: {
    fontWeight: '600',
  },
  // Button Grid Styles
  buttonsContainer: {
    maxWidth: '80%',
    marginTop: 8,
    width: '100%',
  },
  buttonRow: {
    flexDirection: 'row',
    marginBottom: 8,
    justifyContent: 'flex-start',
    width: '100%',
  },
  button: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#007AFF',
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    flex: 1,
    marginRight: 6,
    minWidth: 0,
  },
  buttonSpacing: {
    marginRight: 6,
  },
  emptyButton: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  buttonText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 16,
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  // Input Area
  inputContainer: {
    flexDirection: 'row',
    padding: 8,
    backgroundColor: '#F8F9FA',
    borderTopWidth: 1,
    borderTopColor: '#E9ECEF',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
  },
  textInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#DEE2E6',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    maxHeight: 100,
    backgroundColor: '#FFFFFF',
    fontSize: 16,
    marginLeft: 8,
  },
  micButton: {
    backgroundColor: '#007AFF',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
  },
  micButtonListening: {
    backgroundColor: '#FF3B30',
  },
  micIcon: {
    fontSize: 18,
    color: '#FFFFFF',
  },
  sendButton: {
    backgroundColor: '#007AFF',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50,
  },
  emptyStateText: {
    fontSize: 16,
    color: '#6C757D',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  typingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    alignSelf: 'flex-start',
  },
  typingText: {
    marginLeft: 8,
    color: '#6C757D',
    fontSize: 14,
  },
});

export default ChatBot;