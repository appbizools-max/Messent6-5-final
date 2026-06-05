import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { doc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, db, storage } from '@services/firebase';
import Toast from 'react-native-toast-message';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { PINCODES } from '../../data/pincodes';

export default function ProfileSetupScreen({ navigation }: any) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [selectedPincode, setSelectedPincode] = useState<any>(null);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const handleSearchLocation = (text: string) => {
    setLocationQuery(text);
    if (!text) {
      setSuggestions([]);
      return;
    }
    const queryLower = text.toLowerCase();
    const filtered = PINCODES.filter(item => 
      item.pincode.startsWith(queryLower) || 
      item.city.toLowerCase().includes(queryLower) ||
      item.area.toLowerCase().includes(queryLower)
    ).slice(0, 5);
    setSuggestions(filtered);
  };

  const handleSelectSuggestion = (item: any) => {
    setSelectedPincode(item);
    setLocation(`${item.city}, ${item.state}`);
    setLocationQuery(`${item.area}, ${item.city}, ${item.state} (${item.pincode})`);
    setSuggestions([]);
  };

  const handleSaveProfile = async () => {
    if (!name || !email || !fullAddress || !selectedPincode) {
      Toast.show({
        type: 'error',
        text1: t('profile_setup.required_fields'),
        text2: 'Please fill in name, email, full address and select your location.',
      });
      return;
    }

    setLoading(true);
    const userId = auth.currentUser?.uid;
    try {
      let profileImageUrl = '';

      if (image && userId) {
        const response = await fetch(image);
        const blob = await response.blob();
        const storageRef = ref(storage, `profiles/${userId}`);
        await uploadBytes(storageRef, blob);
        profileImageUrl = await getDownloadURL(storageRef);
      }

      if (userId) {
        await updateDoc(doc(db, 'users', userId), {
          name,
          email,
          fullAddress,
          pincode: selectedPincode.pincode,
          city: selectedPincode.city,
          state: selectedPincode.state,
          area: selectedPincode.area,
          location, // "City, State" for legacy compatibility
          profileImage: profileImageUrl,
          profileCompleted: true,
          updatedAt: new Date(),
        });

        Toast.show({
          type: 'success',
          text1: t('profile_setup.profile_updated'),
          text2: t('profile_setup.account_ready'),
        });

        // Navigation to main app is handled by RootNavigator observing auth state
      }
    } catch (error: any) {
      Toast.show({
        type: 'error',
        text1: t('profile_setup.update_failed'),
        text2: error.message || t('profile_setup.something_wrong'),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoidingView}
      >
        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{t('profile_setup.complete_profile')}</Text>
          <Text style={styles.subtitle}>{t('profile_setup.tell_us_about_you')}</Text>

          {/* Profile Image Picker */}
          <TouchableOpacity onPress={pickImage} style={styles.imagePickerContainer}>
            <View style={styles.imagePreviewContainer}>
              {image ? (
                <Image source={{ uri: image }} style={styles.imagePreview} />
              ) : (
                <View style={styles.addPhotoContainer}>
                  <Ionicons name="camera-outline" size={28} color="#bc36ad" style={{ marginBottom: 4 }} />
                  <Text style={styles.addPhotoText}>{t('profile_setup.add_photo')}</Text>
                </View>
              )}
            </View>
          </TouchableOpacity>

          {/* Form Fields */}
          <View style={styles.formContainer}>
            {/* Full Name */}
            <View style={styles.fieldContainer}>
              <Text style={styles.label}>{t('profile_setup.full_name')}</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="person-outline" size={20} color="#bc36ad" style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder={t('profile_setup.john_doe')}
                  placeholderTextColor="#94a3b8"
                  value={name}
                  onChangeText={setName}
                />
              </View>
            </View>

            {/* Email Address */}
            <View style={styles.fieldContainer}>
              <Text style={styles.label}>{t('profile_setup.email_address')}</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="mail-outline" size={20} color="#bc36ad" style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder={t('profile_setup.john_email')}
                  placeholderTextColor="#94a3b8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                />
              </View>
            </View>

            {/* Full Address */}
            <View style={styles.fieldContainer}>
              <Text style={styles.label}>Full Address (House No, Street, Landmark)</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="home-outline" size={20} color="#bc36ad" style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Flat 101, Malleshwaram Road"
                  placeholderTextColor="#94a3b8"
                  value={fullAddress}
                  onChangeText={setFullAddress}
                />
              </View>
            </View>

            {/* Searchable Location Autocomplete */}
            <View style={styles.fieldContainer}>
              <Text style={styles.label}>Select Location (City, Area, or Pincode)</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="location-outline" size={20} color="#bc36ad" style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Search and select location..."
                  placeholderTextColor="#94a3b8"
                  value={locationQuery}
                  onChangeText={handleSearchLocation}
                />
              </View>

              {/* Suggestions Overlay */}
              {suggestions.length > 0 && (
                <View style={styles.suggestionsContainer}>
                  {suggestions.map((item, idx) => (
                    <TouchableOpacity
                      key={`${item.pincode}-${idx}`}
                      style={styles.suggestionItem}
                      onPress={() => handleSelectSuggestion(item)}
                    >
                      <Ionicons name="location-sharp" size={16} color="#bc36ad" style={{ marginRight: 8 }} />
                      <Text style={styles.suggestionText} numberOfLines={1}>
                        {item.area}, {item.city}, {item.state} ({item.pincode})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            onPress={handleSaveProfile}
            disabled={loading}
            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
          >
            {loading ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.submitButtonText}>
                {t('profile_setup.start_exploring')}
              </Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 48,
    paddingBottom: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#111827',
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '500',
    marginBottom: 32,
  },
  imagePickerContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  imagePreviewContainer: {
    width: 120,
    height: 120,
    backgroundColor: '#FDF4FF',
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#bc36ad',
    overflow: 'hidden',
  },
  imagePreview: {
    width: '100%',
    height: '100%',
  },
  addPhotoContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhotoText: {
    color: '#bc36ad',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  formContainer: {
    marginBottom: 16,
    gap: 18,
  },
  fieldContainer: {
    position: 'relative',
  },
  label: {
    color: '#374151',
    fontWeight: '700',
    fontSize: 13,
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  fieldIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
    color: '#111827',
    fontWeight: '600',
  },
  suggestionsContainer: {
    backgroundColor: 'white',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginTop: 6,
    maxHeight: 250,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
    zIndex: 1000,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  suggestionText: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '600',
    flex: 1,
  },
  submitButton: {
    paddingVertical: 16,
    borderRadius: 12,
    marginTop: 30,
    backgroundColor: '#bc36ad',
    shadowColor: '#bc36ad',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 2,
  },
  submitButtonDisabled: {
    backgroundColor: '#D1D5DB',
  },
  submitButtonText: {
    color: '#FFFFFF',
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 16,
  },
});
