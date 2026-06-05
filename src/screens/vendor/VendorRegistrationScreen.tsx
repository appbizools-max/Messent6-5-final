import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Modal,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { auth, db } from '../../services/firebase';
import { doc, setDoc, updateDoc, getDoc, serverTimestamp, collection } from 'firebase/firestore';
import Toast from 'react-native-toast-message';
import { FlatList } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  requestForegroundPermissionsAsync,
  getCurrentPositionAsync,
  reverseGeocodeAsync,
  Accuracy
} from 'expo-location';
import { ALL_CATEGORIES } from '../../data/categories';
import { ALL_PRODUCTS } from '../../data/products';

const SERVICE_CATEGORIES = ALL_CATEGORIES.map(cat => cat.name);
const PRODUCT_CATEGORIES = ALL_PRODUCTS.map(prod => prod.name);
const DAYS_OF_WEEK = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'
];
const STEP_NAMES = [
  'Upload Logo',
  'Business Details',
  'Industry Type',
  'Location & Contact',
  'Legal & Documents',
  'Review & Launch'
];


export default function VendorRegistrationScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const isEditing = route.params?.isEditing || false;
  const planData = route.params?.planData || null;
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEditing);
  
  // Registration state
  const [logo, setLogo] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState('');
  const [subCategory, setSubCategory] = useState('');
  const [type, setType] = useState('service');
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [description, setDescription] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(isEditing);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [gstNumber, setGstNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [vendorPincode, setVendorPincode] = useState('');
  const [vendorCity, setVendorCity] = useState('');
  
  // Modal states
  const [showSubModal, setShowSubModal] = useState(false);
  const [subSearchQuery, setSubSearchQuery] = useState('');
  
  // Step indicator state (1 to 6)
  const [expandedStep, setExpandedStep] = useState<number>(1);

  // Load existing vendor data if in editing mode
  useEffect(() => {
    if (isEditing) {
      fetchBusinessData();
    }
  }, [isEditing]);

  // Auto-capture GPS location if Step 4 is reached
  useEffect(() => {
    if (expandedStep === 4 && !latitude && !longitude) {
      getCurrentLocation();
    }
  }, [expandedStep]);

  const fetchBusinessData = async () => {
    try {
      const userId = auth.currentUser?.uid;
      if (!userId) return;

      const userDocSnap = await getDoc(doc(db, 'users', userId));
      let businessId = null;
      
      if (userDocSnap.exists()) {
        const userData = userDocSnap.data();
        businessId = userData.businessId;
      }
      
      const docId = businessId || userId;
      const docSnap = await getDoc(doc(db, 'vendors', docId));
      
      if (docSnap.exists()) {
        const data = docSnap.data();
        setBusinessName(data.businessName || '');
        setCategory(data.category || '');
        setSubCategory(data.subCategory || '');
        setType(data.type || 'service');
        setLocation(data.location || '');
        setPhone(data.phone || '');
        setDescription(data.description || '');
        setLatitude(data.latitude || null);
        setLongitude(data.longitude || null);
        setImages(data.images || []);
        setGstNumber(data.gstNumber || '');
        setPanNumber(data.panNumber || '');
        setVendorPincode(data.pincode || '');
        setVendorCity(data.city || '');
        if (data.image) {
          setLogo(data.image);
        } else if (data.images && data.images.length > 0) {
          setLogo(data.images[0]);
        }
      }
    } catch (error) {
      console.error("Error fetching business data:", error);
    } finally {
      setInitialLoading(false);
    }
  };

  const pickLogo = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Toast.show({
        type: 'error',
        text1: 'Permission Required',
        text2: 'Please allow access to your photos to upload media!'
      });
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled) {
      setLogo(result.assets[0].uri);
    }
  };

  const getCurrentLocation = async () => {
    try {
      setLoading(true);
      let { status } = await requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Toast.show({ type: 'error', text1: 'Permission Denied', text2: 'Enable location in settings' });
        return;
      }
      let loc = await getCurrentPositionAsync({
        accuracy: Accuracy.High,
      });

      const { latitude, longitude } = loc.coords;
      setLatitude(latitude);
      setLongitude(longitude);

      let addressArr = await reverseGeocodeAsync({ latitude, longitude });
      if (addressArr.length > 0) {
        const a = addressArr[0];
        const parts = [
          a.name,
          a.streetNumber,
          a.street,
          a.district,
          a.city,
          a.subregion,
          a.region,
          a.postalCode
        ].filter(p => p && String(p).trim() !== '');
        
        const formatted = parts.join(', ');
        setLocation(formatted || `${latitude}, ${longitude}`);
        
        // Save pincode and city as separate fields for reliable location matching
        if (a.postalCode) setVendorPincode(String(a.postalCode).trim());
        if (a.city) setVendorCity(String(a.city).trim());
        else if (a.subregion) setVendorCity(String(a.subregion).trim());
      }

      Toast.show({ type: 'success', text1: 'Location Fixed', text2: 'Exact device location captured' });
    } catch (error: any) {
      Toast.show({ type: 'error', text1: 'Location Error', text2: error.message });
    } finally {
      setLoading(false);
    }
  };

  // Flattened list of all subcategories with their parent categories
  const allSubCategoriesWithParent = React.useMemo(() => {
    const source = type === 'service' ? ALL_CATEGORIES : ALL_PRODUCTS;
    const flattened: { subCategory: string; parentCategory: string }[] = [];
    source.forEach(cat => {
      cat.subCategories.forEach(sub => {
        flattened.push({ subCategory: sub, parentCategory: cat.name });
      });
    });
    return flattened;
  }, [type]);

  const subCategoriesToDisplay = (() => {
    if (!category) {
      return allSubCategoriesWithParent
        .filter(item => item.subCategory.toLowerCase().includes(subSearchQuery.toLowerCase()));
    }
    const source = type === 'service' ? ALL_CATEGORIES : ALL_PRODUCTS;
    const found = source.find(c => c.name === category);
    return (found?.subCategories || []).filter(sub =>
      sub.toLowerCase().includes(subSearchQuery.toLowerCase())
    ).map(sub => ({ subCategory: sub, parentCategory: category }));
  })();

  const handleSubCategorySelect = (item: { subCategory: string; parentCategory: string }) => {
    setSubCategory(item.subCategory);
    setCategory(item.parentCategory);
    setShowSubModal(false);
    setSubSearchQuery('');
  };

  const handleSave = async () => {
    if (!businessName || !category || !subCategory || !location || !phone || !description) {
      Toast.show({ type: 'error', text1: 'Required Fields', text2: 'Please fill in all business details' });
      return;
    }

    if (!termsAccepted) {
      Toast.show({ type: 'error', text1: 'Terms Required', text2: 'Please accept terms and conditions' });
      return;
    }

    setLoading(true);
    try {
      const userId = auth.currentUser?.uid;
      if (!userId) throw new Error('User not logged in');

      const vendorData: any = {
        businessName,
        category,
        subCategory,
        type,
        location,
        phone,
        description,
        images: logo ? [logo, ...images.filter(x => x !== logo)] : images,
        image: logo || '',
        latitude,
        longitude,
        pincode: vendorPincode || '',
        city: vendorCity || '',
        gstNumber,
        panNumber,
        updatedAt: serverTimestamp(),
      };

      if (planData) {
        vendorData.planId = planData.planId;
        vendorData.planDurationId = planData.planDurationId;
        vendorData.paymentOption = planData.paymentOption;
        vendorData.totalPayable = planData.totalPayable;
        vendorData.subscriptionStatus = 'pending_payment';
      }

      if (isEditing) {
        const userDocSnap = await getDoc(doc(db, 'users', userId));
        let businessId = userId; 
        
        if (userDocSnap.exists()) {
          const userData = userDocSnap.data();
          if (userData.businessId) {
            businessId = userData.businessId;
          }
        }
        
        await updateDoc(doc(db, 'vendors', businessId), vendorData);
        Toast.show({ type: 'success', text1: 'Success', text2: 'Business details updated!' });
        navigation.goBack();
      } else {
        vendorData.ownerId = userId;
        vendorData.userId = userId; 
        vendorData.status = 'active'; 
        vendorData.createdAt = serverTimestamp();
        vendorData.publiclyVisible = true; // Immediately visible to users in the same area

        const businessRef = doc(collection(db, 'vendors'));
        await setDoc(businessRef, vendorData);
        
        await updateDoc(doc(db, 'users', userId), {
          isVendor: true,
          vendorStatus: 'pending_payment',
          businessId: businessRef.id,
        });

        Toast.show({ type: 'success', text1: 'Registration Complete', text2: 'Your business profile is live!' });
        navigation.navigate('VendorDashboard');
      }
    } catch (error: any) {
      Toast.show({ type: 'error', text1: 'Operation Failed', text2: error.message });
    } finally {
      setLoading(false);
    }
  };

  const handleNextStep = () => {
    if (expandedStep === 1 && !logo) {
      Toast.show({ type: 'info', text1: 'Logo Upload', text2: 'Uploading a logo is highly recommended' });
    }
    if (expandedStep === 2 && !businessName) {
      Toast.show({ type: 'error', text1: 'Name Required', text2: 'Please enter your Business Name' });
      return;
    }
    if (expandedStep === 3 && (!category || !subCategory)) {
      Toast.show({ type: 'error', text1: 'Category Required', text2: 'Please select your Industry Category' });
      return;
    }
    if (expandedStep === 4 && (!location || !phone)) {
      Toast.show({ type: 'error', text1: 'Location & Phone Required', text2: 'Please enter address and contact number' });
      return;
    }

    if (expandedStep < 6) {
      setExpandedStep(expandedStep + 1);
    } else {
      handleSave();
    }
  };

  const handlePrevStep = () => {
    if (expandedStep > 1) {
      setExpandedStep(expandedStep - 1);
    } else {
      navigation.goBack();
    }
  };

  const renderStepIndicator = () => {
    return (
      <View style={styles.indicatorContainer}>
        {[1, 2, 3, 4, 5, 6].map((stepNum) => {
          const isCompleted = stepNum < expandedStep;
          const isActive = stepNum === expandedStep;
          
          return (
            <React.Fragment key={stepNum}>
              <TouchableOpacity
                style={[
                  styles.indicatorCircle,
                  isActive && styles.indicatorCircleActive,
                  isCompleted && styles.indicatorCircleCompleted
                ]}
                disabled={stepNum > expandedStep}
                onPress={() => setExpandedStep(stepNum)}
              >
                {isCompleted ? (
                  <Ionicons name="checkmark" size={12} color="white" />
                ) : (
                  <Text style={[styles.indicatorText, isActive && styles.indicatorTextActive]}>
                    {stepNum}
                  </Text>
                )}
              </TouchableOpacity>
              {stepNum < 6 && (
                <View 
                  style={[
                    styles.indicatorLine, 
                    stepNum < expandedStep && styles.indicatorLineCompleted
                  ]} 
                />
              )}
            </React.Fragment>
          );
        })}
      </View>
    );
  };

  const renderStep1 = () => (
    <View style={styles.stepContainer}>
      <Text style={styles.stepTitle}>Upload Business Logo</Text>
      <Text style={styles.stepSubtitle}>
        First impressions matter! Upload your official business logo to stand out in search lists.
      </Text>
      
      <View style={styles.logoUploadContainer}>
        {logo ? (
          <View style={styles.logoPreviewWrapper}>
            <Image source={{ uri: logo }} style={styles.logoPreviewImage} />
            <TouchableOpacity style={styles.removeLogoBadge} onPress={() => setLogo(null)}>
              <Ionicons name="trash-outline" size={16} color="white" />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={styles.logoPlaceholderBox} onPress={pickLogo}>
            <LinearGradient
              colors={['#fdf4ff', '#f5f3ff']}
              style={styles.logoPlaceholderGradient}
            >
              <View style={styles.uploadIconBackground}>
                <Ionicons name="image-outline" size={38} color="#bc36ad" />
              </View>
              <Text style={styles.uploadMainText}>Tap to upload logo</Text>
              <Text style={styles.uploadSubText}>PNG or JPG (Max 5MB)</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderStep2 = () => (
    <View style={styles.stepContainer}>
      <Text style={styles.stepTitle}>Business Details</Text>
      <Text style={styles.stepSubtitle}>
        Let's name your business and choose the description that fits best.
      </Text>

      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>BUSINESS NAME *</Text>
        <View style={styles.inputWrapper}>
          <Ionicons name="business-outline" size={20} color="#bc36ad" style={styles.inputIcon} />
          <TextInput
            style={styles.textInput}
            placeholder="e.g. Athidi Grand Restaurant"
            placeholderTextColor="#94a3b8"
            value={businessName}
            onChangeText={setBusinessName}
          />
        </View>
      </View>

      <Text style={[styles.inputLabel, { marginTop: 24, marginBottom: 12 }]}>BUSINESS TYPE *</Text>
      <View style={styles.typeOptionsRow}>
        <TouchableOpacity
          style={[styles.typeOptionCard, type === 'service' && styles.typeOptionCardActive]}
          onPress={() => setType('service')}
        >
          <View style={[styles.typeIconBox, type === 'service' && styles.typeIconBoxActive]}>
            <Ionicons name="construct-outline" size={24} color={type === 'service' ? 'white' : '#64748b'} />
          </View>
          <Text style={[styles.typeTitle, type === 'service' && styles.typeTitleActive]}>
            Service & Retail
          </Text>
          <Text style={styles.typeDesc}>
            For local shops, services, rentals, or direct retail trading.
          </Text>
          {type === 'service' && (
            <View style={styles.selectedCheckBadge}>
              <Ionicons name="checkmark" size={12} color="white" />
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.typeOptionCard, type === 'product' && styles.typeOptionCardActive]}
          onPress={() => setType('product')}
        >
          <View style={[styles.typeIconBox, type === 'product' && styles.typeIconBoxActive]}>
            <Ionicons name="cart-outline" size={24} color={type === 'product' ? 'white' : '#64748b'} />
          </View>
          <Text style={[styles.typeTitle, type === 'product' && styles.typeTitleActive]}>
            Manufacturer & B2B
          </Text>
          <Text style={styles.typeDesc}>
            For factories, wholesale suppliers, or bulk product sourcing.
          </Text>
          {type === 'product' && (
            <View style={styles.selectedCheckBadge}>
              <Ionicons name="checkmark" size={12} color="white" />
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderStep3 = () => (
    <View style={styles.stepContainer}>
      <Text style={styles.stepTitle}>Industry Type</Text>
      <Text style={styles.stepSubtitle}>
        Select your sub-category to help customers filter and find you easily.
      </Text>

      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>SUB-CATEGORY *</Text>
        <TouchableOpacity
          style={styles.dropdownTrigger}
          onPress={() => setShowSubModal(true)}
        >
          <Ionicons name="layers-outline" size={20} color="#bc36ad" style={styles.inputIcon} />
          <Text style={[styles.dropdownValueText, !subCategory && { color: '#94a3b8' }]}>
            {subCategory || 'Select your business niche...'}
          </Text>
          <Ionicons name="chevron-down" size={20} color="#94a3b8" style={styles.dropdownChevron} />
        </TouchableOpacity>
      </View>

      <View style={[styles.inputGroup, { marginTop: 20 }]}>
        <Text style={styles.inputLabel}>MAIN CATEGORY (AUTO-SELECTED)</Text>
        <View style={[styles.dropdownTrigger, { backgroundColor: '#f8fafc', borderColor: '#e2e8f0', opacity: 0.8 }]}>
          <Ionicons name="grid-outline" size={20} color="#64748b" style={styles.inputIcon} />
          <Text style={[styles.dropdownValueText, { color: category ? '#334155' : '#94a3b8' }]}>
            {category || 'Auto-selected based on subcategory'}
          </Text>
          <Ionicons name="checkmark-circle" size={18} color={category ? '#10b981' : '#cbd5e1'} style={styles.dropdownChevron} />
        </View>
      </View>
    </View>
  );

  const renderStep4 = () => (
    <View style={styles.stepContainer}>
      <Text style={styles.stepTitle}>Location & Contact</Text>
      <Text style={styles.stepSubtitle}>
        Provide your primary contact phone and exact physical address.
      </Text>

      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>CONTACT PHONE *</Text>
        <View style={styles.inputWrapper}>
          <Ionicons name="call-outline" size={20} color="#bc36ad" style={styles.inputIcon} />
          <TextInput
            style={styles.textInput}
            placeholder="e.g. +91 95738 38144"
            placeholderTextColor="#94a3b8"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
          />
        </View>
      </View>

      <View style={[styles.inputGroup, { marginTop: 20 }]}>
        <Text style={styles.inputLabel}>BUSINESS ADDRESS *</Text>
        <View style={[styles.inputWrapper, { height: 90, alignItems: 'flex-start', paddingTop: 12 }]}>
          <Ionicons name="map-outline" size={20} color="#bc36ad" style={[styles.inputIcon, { marginTop: 2 }]} />
          <TextInput
            style={[styles.textInput, { height: '100%', textAlignVertical: 'top' }]}
            placeholder="Enter physical shop address..."
            placeholderTextColor="#94a3b8"
            multiline
            value={location}
            onChangeText={setLocation}
          />
        </View>
      </View>

      <View style={{ marginTop: 20 }}>
        <TouchableOpacity
          style={styles.detectLocationBtn}
          onPress={getCurrentLocation}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <>
              <Ionicons name="locate" size={20} color="white" />
              <Text style={styles.detectLocationBtnText}>Auto-Detect GPS Location</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {latitude && longitude ? (
        <View style={styles.locationCapturedCard}>
          <Ionicons name="checkmark-circle" size={24} color="#10b981" />
          <View style={styles.capturedLocationInfo}>
            <Text style={styles.capturedLocationTitle}>GPS Coordinates Fixed</Text>
            <Text style={styles.capturedLocationSub}>
              Lat: {latitude.toFixed(6)}, Lng: {longitude.toFixed(6)}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.locationWarningCard}>
          <Ionicons name="warning-outline" size={20} color="#f59e0b" style={{ marginRight: 10 }} />
          <Text style={styles.locationWarningText}>
            Detecting device location helps local customers discover your business nearby.
          </Text>
        </View>
      )}
    </View>
  );

  const renderStep5 = () => (
    <View style={styles.stepContainer}>
      <Text style={styles.stepTitle}>Legal & Documents</Text>
      <Text style={styles.stepSubtitle}>
        Provide verification details to get a verified badge and build trust.
      </Text>

      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>GSTIN NUMBER (OPTIONAL)</Text>
        <View style={styles.inputWrapper}>
          <Ionicons name="receipt-outline" size={20} color="#bc36ad" style={styles.inputIcon} />
          <TextInput
            style={styles.textInput}
            placeholder="e.g. 22AAAAA0000A1Z5"
            placeholderTextColor="#94a3b8"
            autoCapitalize="characters"
            value={gstNumber}
            onChangeText={setGstNumber}
          />
        </View>
      </View>

      <View style={[styles.inputGroup, { marginTop: 20 }]}>
        <Text style={styles.inputLabel}>BUSINESS PAN CARD (OPTIONAL)</Text>
        <View style={styles.inputWrapper}>
          <Ionicons name="card-outline" size={20} color="#bc36ad" style={styles.inputIcon} />
          <TextInput
            style={styles.textInput}
            placeholder="e.g. ABCDE1234F"
            placeholderTextColor="#94a3b8"
            autoCapitalize="characters"
            value={panNumber}
            onChangeText={setPanNumber}
          />
        </View>
      </View>

      <TouchableOpacity style={styles.uploadDocButton}>
        <Ionicons name="cloud-upload-outline" size={20} color="#bc36ad" />
        <Text style={styles.uploadDocText}>Upload Trade License / Certificate</Text>
      </TouchableOpacity>
    </View>
  );

  const renderStep6 = () => (
    <View style={styles.stepContainer}>
      <Text style={styles.stepTitle}>Description & Review</Text>
      <Text style={styles.stepSubtitle}>
        Write a short summary of your business and verify your listing details.
      </Text>

      <View style={styles.inputGroup}>
        <Text style={styles.inputLabel}>BUSINESS DESCRIPTION *</Text>
        <View style={[styles.inputWrapper, { height: 100, alignItems: 'flex-start', paddingTop: 12 }]}>
          <Ionicons name="document-text-outline" size={20} color="#bc36ad" style={[styles.inputIcon, { marginTop: 2 }]} />
          <TextInput
            style={[styles.textInput, { height: '100%', textAlignVertical: 'top' }]}
            placeholder="Describe your products, services, specialties, or timings..."
            placeholderTextColor="#94a3b8"
            multiline
            value={description}
            onChangeText={setDescription}
          />
        </View>
      </View>

      <Text style={[styles.inputLabel, { marginTop: 20, marginBottom: 8 }]}>VERIFY DETAILS</Text>
      <View style={styles.reviewSummaryCard}>
        <View style={styles.reviewRow}>
          <Text style={styles.reviewLabel}>Business Name:</Text>
          <Text style={styles.reviewValue}>{businessName || 'Not entered'}</Text>
        </View>
        <View style={styles.reviewRow}>
          <Text style={styles.reviewLabel}>Category:</Text>
          <Text style={styles.reviewValue}>{subCategory || 'None'}</Text>
        </View>
        <View style={styles.reviewRow}>
          <Text style={styles.reviewLabel}>Type:</Text>
          <Text style={styles.reviewValue}>
            {type === 'service' ? 'Service & Retail' : 'Manufacturer & B2B'}
          </Text>
        </View>
        <View style={styles.reviewRow}>
          <Text style={styles.reviewLabel}>Contact Phone:</Text>
          <Text style={styles.reviewValue}>{phone || 'Not entered'}</Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.checkboxContainer}
        onPress={() => setTermsAccepted(!termsAccepted)}
      >
        <View style={[styles.checkbox, termsAccepted && styles.checkboxActive]}>
          {termsAccepted && <Ionicons name="checkmark" size={12} color="white" />}
        </View>
        <Text style={styles.checkboxLabel}>
          I agree to the <Text style={styles.checkboxLink} onPress={() => navigation.navigate('TermsConditions')}>Terms & Conditions</Text> and confirm the details are correct.
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderStepContent = () => {
    switch (expandedStep) {
      case 1: return renderStep1();
      case 2: return renderStep2();
      case 3: return renderStep3();
      case 4: return renderStep4();
      case 5: return renderStep5();
      case 6: return renderStep6();
      default: return null;
    }
  };

  if (initialLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#bc36ad" />
        <Text style={styles.loadingText}>Fetching business profile...</Text>
      </View>
    );
  }

  const progressPercent = Math.round((expandedStep / 6) * 100);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      
      {/* Premium Wizard Header */}
      <View style={styles.header}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerTop}>
            <TouchableOpacity onPress={handlePrevStep} style={styles.backCircle}>
              <Ionicons name="chevron-back" size={24} color="#1e293b" />
            </TouchableOpacity>
            <View style={styles.headerTitleContainer}>
              <Text style={styles.headerTitle}>Business Registration</Text>
              <Text style={styles.headerSubtitle}>Step {expandedStep} of 6: {STEP_NAMES[expandedStep - 1]} ({progressPercent}% Completed)</Text>
            </View>
          </View>
          {renderStepIndicator()}
        </SafeAreaView>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView 
          showsVerticalScrollIndicator={false} 
          contentContainerStyle={styles.scrollContent}
        >
          {renderStepContent()}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Sticky Footer Navigation Bar */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {expandedStep > 1 && (
          <TouchableOpacity 
            style={styles.backButton} 
            onPress={handlePrevStep}
          >
            <Text style={styles.backButtonText}>Back</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.submitButton, expandedStep === 1 && { width: '100%' }]}
          onPress={handleNextStep}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <>
              <Text style={styles.submitButtonText}>
                {expandedStep < 6 ? 'Next Step' : 'Launch Business'}
              </Text>
              <Ionicons 
                name={expandedStep < 6 ? 'arrow-forward-outline' : 'rocket-outline'} 
                size={18} 
                color="white" 
              />
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Subcategory List Selection Modal */}
      <Modal visible={showSubModal} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select Sub-Category</Text>
            <TouchableOpacity onPress={() => setShowSubModal(false)}>
              <Ionicons name="close-circle" size={32} color="#94a3b8" />
            </TouchableOpacity>
          </View>
          <View style={styles.modalSearchContainer}>
            <Ionicons name="search" size={20} color="#94a3b8" />
            <TextInput
              style={styles.modalSearchInput}
              placeholder="Search niche categories..."
              value={subSearchQuery}
              onChangeText={setSubSearchQuery}
            />
          </View>
          <FlatList
            data={subCategoriesToDisplay}
            keyExtractor={(item) => `${item.subCategory}-${item.parentCategory}`}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.categoryItem}
                onPress={() => handleSubCategorySelect(item)}
              >
                <View>
                  <Text style={styles.categoryItemText}>{item.subCategory}</Text>
                  <Text style={styles.categorySubText}>{item.parentCategory}</Text>
                </View>
                {subCategory === item.subCategory && category === item.parentCategory && (
                  <Ionicons name="checkmark-circle" size={20} color="#bc36ad" />
                )}
              </TouchableOpacity>
            )}
            contentContainerStyle={{ paddingBottom: 40 }}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  loadingText: {
    marginTop: 15,
    color: '#bc36ad',
    fontWeight: 'bold',
    fontSize: 15,
  },
  
  // Header
  header: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 15,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  backCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  headerTitleContainer: {
    flex: 1,
    marginLeft: 15,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1e293b',
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#bc36ad',
    marginTop: 2,
  },
  
  // Step indicator circles
  indicatorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 30,
    marginTop: 20,
  },
  indicatorCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  indicatorCircleActive: {
    borderColor: '#bc36ad',
    backgroundColor: '#fdf4ff',
  },
  indicatorCircleCompleted: {
    borderColor: '#10b981',
    backgroundColor: '#10b981',
  },
  indicatorText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748b',
  },
  indicatorTextActive: {
    color: '#bc36ad',
    fontWeight: '900',
  },
  indicatorLine: {
    flex: 1,
    height: 2,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 4,
  },
  indicatorLineCompleted: {
    backgroundColor: '#10b981',
  },
  
  // Content scroll
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 100,
  },
  
  // Step layout
  stepContainer: {
    flex: 1,
  },
  stepTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1e293b',
    marginBottom: 8,
  },
  stepSubtitle: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '500',
    lineHeight: 20,
    marginBottom: 28,
  },
  
  // Step 1 - Logo Upload
  logoUploadContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  logoPreviewWrapper: {
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 4,
    borderColor: '#fdf4ff',
    position: 'relative',
    shadowColor: '#bc36ad',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 15,
    elevation: 5,
  },
  logoPreviewImage: {
    width: '100%',
    height: '100%',
    borderRadius: 90,
  },
  removeLogoBadge: {
    position: 'absolute',
    bottom: 5,
    right: 5,
    backgroundColor: '#ef4444',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  logoPlaceholderBox: {
    width: 200,
    height: 200,
    borderRadius: 100,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#bc36ad',
    borderStyle: 'dashed',
  },
  logoPlaceholderGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  uploadIconBackground: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
  },
  uploadMainText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#bc36ad',
    marginBottom: 4,
  },
  uploadSubText: {
    fontSize: 10,
    color: '#94a3b8',
    fontWeight: '600',
  },
  
  // Step 2 - Details & Type
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '900',
    color: '#94a3b8',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#f1f5f9',
    paddingHorizontal: 16,
    height: 52,
  },
  inputIcon: {
    marginRight: 12,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
  },
  typeOptionsRow: {
    flexDirection: 'row',
    gap: 16,
  },
  typeOptionCard: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#f1f5f9',
    padding: 16,
    alignItems: 'center',
    position: 'relative',
  },
  typeOptionCardActive: {
    borderColor: '#bc36ad',
    backgroundColor: '#fdf4ff',
    shadowColor: '#bc36ad',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  typeIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  typeIconBoxActive: {
    backgroundColor: '#bc36ad',
    borderColor: '#bc36ad',
  },
  typeTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 6,
    textAlign: 'center',
  },
  typeTitleActive: {
    color: '#bc36ad',
  },
  typeDesc: {
    fontSize: 10,
    color: '#94a3b8',
    fontWeight: '600',
    lineHeight: 14,
    textAlign: 'center',
  },
  selectedCheckBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#bc36ad',
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  // Step 3 - Industry Dropdowns
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#f1f5f9',
    paddingHorizontal: 16,
    height: 52,
  },
  dropdownValueText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
  },
  dropdownChevron: {
    marginLeft: 8,
  },
  
  // Step 4 - Location & Phone
  detectLocationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#bc36ad',
    height: 48,
    borderRadius: 14,
    gap: 8,
    shadowColor: '#bc36ad',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  detectLocationBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  locationCapturedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    padding: 16,
    borderRadius: 14,
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: '#dcfce7',
  },
  capturedLocationInfo: {
    marginLeft: 12,
    flex: 1,
  },
  capturedLocationTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#166534',
    marginBottom: 2,
  },
  capturedLocationSub: {
    fontSize: 11,
    color: '#15803d',
    fontWeight: '600',
  },
  locationWarningCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    padding: 14,
    borderRadius: 14,
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: '#fef3c7',
  },
  locationWarningText: {
    flex: 1,
    fontSize: 11,
    color: '#b45309',
    fontWeight: '600',
    lineHeight: 16,
  },
  
  // Step 5 - Docs Upload
  uploadDocButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fdf4ff',
    borderWidth: 1.5,
    borderColor: '#fae8ff',
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 10,
    gap: 8,
  },
  uploadDocText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#bc36ad',
  },
  
  // Step 6 - Description & Review
  reviewSummaryCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#f1f5f9',
    marginBottom: 20,
    gap: 12,
  },
  reviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748b',
  },
  reviewValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1e293b',
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 10,
    paddingRight: 10,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    marginTop: 2,
  },
  checkboxActive: {
    backgroundColor: '#bc36ad',
    borderColor: '#bc36ad',
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
    lineHeight: 18,
  },
  checkboxLink: {
    color: '#bc36ad',
    fontWeight: '700',
  },
  
  // Footer
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 12,
  },
  backButton: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#475569',
  },
  submitButton: {
    flex: 2,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#bc36ad',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#bc36ad',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  submitButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  
  // Modal styles
  modalContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#1e293b',
  },
  modalSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    margin: 20,
    paddingHorizontal: 16,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#f1f5f9',
  },
  modalSearchInput: {
    flex: 1,
    marginLeft: 12,
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
  },
  categoryItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  categoryItemText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#475569',
  },
  categorySubText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94a3b8',
    marginTop: 2,
  },
});