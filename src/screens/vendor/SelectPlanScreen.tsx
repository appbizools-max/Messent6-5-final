import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  ActivityIndicator,
  Image,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { doc, updateDoc, getDoc, setDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../../services/firebase';
import Toast from 'react-native-toast-message';
import razorpayService from '../../services/razorpay.service';
import RazorpayCheckout from 'react-native-razorpay';
import notificationService from '../../services/notification.service';

const { width } = Dimensions.get('window');

const PLANS = [
  {
    id: 'big',
    name: 'Premium Plan',
    price: 799,
    color: '#2563EB',
    icon: 'crown',
    mostPopular: true,
    features: [
      { text: 'Top visibility', icon: 'checkmark-circle' },
      { text: 'Search visibility', icon: 'checkmark-circle' },
      { text: 'Trusted symbol', icon: 'checkmark-circle', badge: 'trusted' },
      { text: 'Recommended symbol', icon: 'checkmark-circle', badge: 'star' },
      { text: 'Guaranteed leads', icon: 'checkmark-circle', tag: 'Guarantee' },
      { text: 'Customer support', icon: 'checkmark-circle', tag: 'Priority' },
      { text: 'Free Job Posting', icon: 'briefcase', tag: 'Free' },
    ]
  },
  {
    id: 'small',
    name: 'Smart Plan',
    price: 499,
    color: '#f97316',
    icon: 'star',
    features: [
      { text: 'Standard visibility', icon: 'checkmark-circle' },
      { text: 'Search visibility', icon: 'checkmark-circle' },
      { text: 'Recommended symbol', icon: 'checkmark-circle', badge: 'star' },
      { text: 'Guaranteed leads', icon: 'checkmark-circle', tag: 'Guarantee' },
      { text: 'Customer support', icon: 'checkmark-circle', tag: 'Priority' },
      { text: 'Free Job Posting', icon: 'briefcase', tag: 'Free' },
    ]
  }
];

const DURATIONS = [
  { id: 'big_1', planId: 'big', months: 1, price: 799, oldPrice: 799, save: '0%', monthly: 799, label: 'Starter', color: '#2563EB' },
  { id: 'big_6', planId: 'big', months: 6, price: 4599, oldPrice: 4794, save: '4%', monthly: 766, label: 'Popular', color: '#2563EB' },
  { id: 'big_12', planId: 'big', months: 12, price: 9199, oldPrice: 9588, save: '4%', monthly: 767, label: 'Best Value', color: '#2563EB' },
  { id: 'small_1', planId: 'small', months: 1, price: 499, oldPrice: 499, save: '0%', monthly: 499, label: 'Starter', color: '#f97316' },
  { id: 'small_6', planId: 'small', months: 6, price: 2899, oldPrice: 2994, save: '3%', monthly: 483, label: '', color: '#f97316' },
  { id: 'small_12', planId: 'small', months: 12, price: 5699, oldPrice: 5988, save: '4%', monthly: 475, label: '', color: '#f97316' },
];

export default function SelectPlanScreen({ route, navigation }: any) {
  const insets = useSafeAreaInsets();
  const { vendorId } = route.params || {};
  const [loading, setLoading] = useState(false);
  const [loadingBiz, setLoadingBiz] = useState(true);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [activeVendorId, setActiveVendorId] = useState<string | null>(vendorId || null);
  const [selectedPlanId, setSelectedPlanId] = useState('big');
  const [selectedDurationId, setSelectedDurationId] = useState('big_6');
  const [paymentOption, setPaymentOption] = useState<'auto' | 'one-time'>('auto');
  const [takenPlans, setTakenPlans] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const selectedPlan = PLANS.find(p => p.id === selectedPlanId);
  const selectedDuration = DURATIONS.find(d => d.id === selectedDurationId);
  const isUpgrade = route.params?.isUpgrade || false;

  useEffect(() => {
    const fetchBusinesses = async () => {
      try {
        setLoadingBiz(true);
        const userId = auth.currentUser?.uid;
        if (!userId) return;

        const q = query(
          collection(db, 'vendors'),
          where('userId', '==', userId)
        );
        const querySnapshot = await getDocs(q);
        const bizList = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setBusinesses(bizList);

        // Pre-select target vendorId if provided, else default to first
        if (vendorId && bizList.some(b => b.id === vendorId)) {
          setActiveVendorId(vendorId);
        } else if (bizList.length > 0) {
          setActiveVendorId(bizList[0].id);
        }
      } catch (error) {
        console.error("Error fetching user businesses for SelectPlan:", error);
      } finally {
        setLoadingBiz(false);
      }
    };

    fetchBusinesses();
  }, [vendorId]);

  useEffect(() => {
    const fetchTakenPlans = async () => {
      if (!activeVendorId) return;
      try {
        setLoadingHistory(true);
        const q = query(
          collection(db, 'payments'),
          where('vendorId', '==', activeVendorId)
        );
        const snapshot = await getDocs(q);
        const list = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        // Sort by createdAt descending
        list.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setTakenPlans(list);
      } catch (err) {
        console.error("Error fetching taken plans:", err);
      } finally {
        setLoadingHistory(false);
      }
    };

    fetchTakenPlans();
  }, [activeVendorId]);

  const activeBusiness = businesses.find(b => b.id === activeVendorId);
  const isBusinessVerified = activeBusiness ? (activeBusiness.tookVerification || activeBusiness.isVerified) : false;
  const hasActivePlan = !!(activeBusiness?.planExpiry && (new Date(activeBusiness.planExpiry) > new Date()));

  const handleContinue = async () => {
    if (!activeVendorId) {
      Toast.show({
        type: 'error',
        text1: 'No Business Selected',
        text2: 'Please select a business to upgrade.'
      });
      return;
    }

    if (!isBusinessVerified) {
      Toast.show({
        type: 'error',
        text1: 'Verification Required',
        text2: 'This business must be verified before you can upgrade.'
      });
      return;
    }

    if (hasActivePlan) {
      Toast.show({
        type: 'error',
        text1: 'Plan Active',
        text2: 'This business already has an active upgrade plan.'
      });
      return;
    }

    const saveUpgradeToDatabase = async (paymentId: string, orderId: string, signature: string) => {
      if (!activeVendorId) return;
      const expiryDate = new Date();
      expiryDate.setMonth(expiryDate.getMonth() + (selectedDuration?.months || 1));

      await updateDoc(doc(db, 'vendors', activeVendorId), {
        planId: selectedPlanId,
        planDurationId: selectedDurationId,
        planExpiry: expiryDate.toISOString(),
        updatedAt: serverTimestamp(),
      });

      // Write a payment history record
      const paymentRef = doc(collection(db, 'payments'));
      const newPaymentRecord = {
        vendorId: activeVendorId,
        amount: selectedDuration?.price || 0,
        planId: selectedPlanId,
        planName: selectedPlan?.name,
        duration: `${selectedDuration?.months} Month(s)`,
        status: 'success',
        transactionId: paymentId,
        orderId: orderId,
        signature: signature,
        createdAt: new Date().toISOString(),
        paymentMethod: 'Razorpay'
      };
      await setDoc(paymentRef, newPaymentRecord);

      // Refresh the taken plans list state
      setTakenPlans(prev => [{ id: paymentRef.id, ...newPaymentRecord }, ...prev]);

      // 1. Send push notification on device
      try {
        await notificationService.sendLocalNotification(
          'Plan Upgraded successfully! 🎉',
          `Your business "${activeBusiness?.businessName || 'Business'}" is now upgraded to ${selectedPlan?.name}.`
        );
      } catch (pushError) {
        console.error('Error sending local notification:', pushError);
      }

      // 2. Save notification to user db
      try {
        const userId = auth.currentUser?.uid;
        if (userId) {
          const notifRef = doc(collection(db, 'notifications'));
          await setDoc(notifRef, {
            userId: userId,
            title: 'Plan Upgraded successfully! 🎉',
            body: `Your business "${activeBusiness?.businessName || 'Business'}" is now upgraded to ${selectedPlan?.name}.`,
            createdAt: new Date().toISOString(),
            isRead: false
          });
        }
      } catch (dbNotifError) {
        console.error('Error saving db notification:', dbNotifError);
      }

      Alert.alert(
        "Payment Successful",
        `You are now on the ${selectedPlan?.name}!`,
        [{ text: "OK", onPress: () => navigation.goBack() }]
      );
    };

    if (isUpgrade) {
      // Direct payment flow for already registered users using Razorpay
      try {
        setLoading(true);
        const userId = auth.currentUser?.uid;
        if (userId) {
          const userDoc = await getDoc(doc(db, 'users', userId));
          const userData = userDoc.data();

          // Create Razorpay payment options
          const orderId = razorpayService.generateOrderId();
          const paymentOptions = razorpayService.createPaymentOptions({
            amount: selectedDuration?.price || 0,
            name: 'Meesent',
            description: `${selectedPlan?.name} - ${selectedDuration?.months} Months`,
            prefill: {
              name: userData?.name || '',
              email: userData?.email || '',
              contact: userData?.phone || '',
            },
          });

          // Open Razorpay checkout using native wrapper
          try {
            const paymentResult = await RazorpayCheckout.open(paymentOptions as any);
            await saveUpgradeToDatabase(
              paymentResult.razorpay_payment_id,
              paymentResult.razorpay_order_id || orderId,
              paymentResult.razorpay_signature
            );
          } catch (checkoutError: any) {
            console.warn('Razorpay Native Error:', checkoutError);
            const isNativeModuleOffline = !RazorpayCheckout || checkoutError?.message?.includes('Null') || checkoutError?.code === undefined;
            
            Alert.alert(
              isNativeModuleOffline ? 'Razorpay SDK Sandbox Mode' : 'Payment Failed',
              isNativeModuleOffline
                ? 'Razorpay Native Module is not fully loaded in this emulator/device build. Would you like to use simulated sandbox checkout for testing?'
                : `${checkoutError.description || 'Payment was cancelled.'}\n\nUse sandbox payment to save and test instead?`,
              [
                {
                  text: 'Cancel',
                  style: 'cancel',
                  onPress: () => setLoading(false)
                },
                {
                  text: 'Simulate Success',
                  onPress: async () => {
                    try {
                      const simulatedPaymentId = `pay_sim_${Math.random().toString(36).substring(2, 11)}`;
                      await saveUpgradeToDatabase(simulatedPaymentId, orderId, 'simulated_signature');
                    } catch (saveError: any) {
                      Toast.show({ type: 'error', text1: 'Save Error', text2: saveError.message || 'Failed to save upgrade' });
                    } finally {
                      setLoading(false);
                    }
                  }
                }
              ]
            );
          }
        }
      } catch (error: any) {
        console.error('Payment error:', error);
        const errorMessage = error.code === 0 ? 'Payment cancelled' : 'Payment failed. Please try again.';
        Alert.alert("Payment Error", errorMessage);
      } finally {
        setLoading(false);
      }
    } else {
      // New user flow: Navigate to Registration Form with selected plan details
      navigation.navigate('VendorRegistration', {
        planData: {
          planId: selectedPlanId,
          planDurationId: selectedDurationId,
          paymentOption: paymentOption,
          totalPayable: (selectedDuration?.price || 0) + 199,
        }
      });
    }
  };

  return (
    <>
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <StatusBar style="dark" />
        <SafeAreaView edges={['top']} style={{ flex: 1 }}>

          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
              <Ionicons name="chevron-back" size={24} color="#1e293b" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Upgrade Plan</Text>
            <View style={{ width: 40 }} />
          </View>

          {loadingBiz ? (
            <View style={styles.loaderContainer}>
              <ActivityIndicator size="large" color="#2563EB" />
              <Text style={styles.loadingText}>Loading your businesses...</Text>
            </View>
          ) : businesses.length === 0 ? (
            <View style={styles.gateCard}>
              <LinearGradient colors={['#f8fafc', '#ffffff']} style={styles.gateGradient}>
                <View style={[styles.gateIconBox, { backgroundColor: '#f1f5f9' }]}>
                  <Ionicons name="business" size={30} color="#64748b" />
                </View>
                <View style={styles.gateContent}>
                  <Text style={[styles.gateTitle, { color: '#475569' }]}>No Registered Business</Text>
                  <Text style={[styles.gateDesc, { color: '#64748b' }]}>
                    You don't have any registered businesses (Services / Products). Please register a business first to upgrade.
                  </Text>
                  <TouchableOpacity 
                    style={[styles.gateBtn, { backgroundColor: '#bc36ad' }]}
                    onPress={() => navigation.navigate('VendorRegistration')}
                  >
                    <Text style={styles.gateBtnText}>Register Business Now</Text>
                    <Ionicons name="arrow-forward" size={16} color="white" />
                  </TouchableOpacity>
                </View>
              </LinearGradient>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 150 + insets.bottom }}>
              
              {/* Business Selector (If they have businesses) */}
              {businesses.length > 0 && (
                <View style={styles.businessSelectorSection}>
                  <Text style={styles.businessSelectorTitle}>Select Business to Upgrade</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.businessScrollContainer}>
                    {businesses.map((biz) => {
                      const isSelected = activeVendorId === biz.id;
                      const isVerified = biz.tookVerification || biz.isVerified;

                      return (
                        <TouchableOpacity
                          key={biz.id}
                          style={[
                            styles.businessSelectCard,
                            isSelected && styles.businessSelectCardActive,
                          ]}
                          onPress={() => setActiveVendorId(biz.id)}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Ionicons 
                              name={isVerified ? "shield-checkmark" : "shield-outline"} 
                              size={16} 
                              color={isVerified ? "#10b981" : "#f59e0b"} 
                            />
                            <Text style={[styles.businessCardName, isSelected && styles.businessCardNameActive]}>
                              {biz.businessName}
                            </Text>
                          </View>
                          <Text style={styles.businessCardPlan}>
                            {isVerified ? (biz.planId ? `Plan: ${biz.planId.toUpperCase()}` : 'Verified (Free Plan)') : 'Verification Required'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {!isBusinessVerified && activeBusiness ? (
                /* Verification Gate Card */
                <View style={styles.gateCard}>
                  <LinearGradient colors={['#fff7ed', '#ffffff']} style={styles.gateGradient}>
                    <View style={styles.gateIconBox}>
                      <Ionicons name="alert-circle" size={32} color="#f97316" />
                    </View>
                    <View style={styles.gateContent}>
                      <Text style={styles.gateTitle}>Verification Required</Text>
                      <Text style={styles.gateDesc}>
                        "{activeBusiness.businessName}" needs a Lifetime Verification Badge before you can upgrade to a smart/premium plan.
                      </Text>
                      <TouchableOpacity 
                        style={styles.gateBtn}
                        onPress={() => navigation.navigate('BusinessVerification', { vendorId: activeVendorId })}
                      >
                        <Text style={styles.gateBtnText}>Verify Business First - ₹199</Text>
                        <Ionicons name="arrow-forward" size={16} color="white" />
                      </TouchableOpacity>
                    </View>
                  </LinearGradient>
                </View>
              ) : (
                /* Subscription Plan Options (Only open when verified) */
                <>
                  {hasActivePlan && activeBusiness && (
                    <View style={styles.activePlanCard}>
                      <LinearGradient colors={['#eff6ff', '#dbeafe']} style={styles.activePlanGradient}>
                        <View style={styles.activePlanIconBox}>
                          <MaterialCommunityIcons name="crown" size={28} color="#2563EB" />
                        </View>
                        <View style={styles.activePlanContent}>
                          <Text style={styles.activePlanTitle}>Active Subscription</Text>
                          <Text style={styles.activePlanDesc}>
                            {activeBusiness.planId === 'big' ? 'Premium Plan' : activeBusiness.planId === 'small' ? 'Smart Plan' : 'Standard Upgrade Plan'}
                          </Text>
                          {activeBusiness.planExpiry && (
                            <Text style={styles.activePlanExpiry}>
                              Expires on: {new Date(activeBusiness.planExpiry).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
                            </Text>
                          )}
                        </View>
                      </LinearGradient>
                    </View>
                  )}
                  {/* Choose Your Plan */}
                  <View style={styles.sectionHeader}>
                    <View>
                      <Text style={styles.sectionTitle}>Choose Your Plan</Text>
                      <Text style={styles.sectionSubtitle}>All plans include verified badge and trusted visibility</Text>
                    </View>
                    <View style={styles.gstTag}>
                      <Ionicons name="checkmark" size={10} color="#2563EB" />
                      <Text style={styles.gstTagText}>All plans include GST</Text>
                    </View>
                  </View>

                  <View style={styles.planCardRow}>
                    {PLANS.map(plan => (
                      <TouchableOpacity 
                        key={plan.id}
                        style={[
                          styles.planCard, 
                          { borderColor: selectedPlanId === plan.id ? plan.color : '#f1f5f9' },
                          selectedPlanId === plan.id && { borderWidth: 2 },
                          hasActivePlan && { opacity: 0.6 }
                        ]}
                        disabled={hasActivePlan}
                        onPress={() => {
                          setSelectedPlanId(plan.id);
                          // Auto-select first duration of this plan
                          const firstDuration = DURATIONS.find(d => d.planId === plan.id);
                          if (firstDuration) setSelectedDurationId(firstDuration.id);
                        }}
                      >
                        {plan.mostPopular && (
                          <View style={styles.popularRibbon}>
                            <Text style={styles.popularRibbonText}>MOST POPULAR</Text>
                          </View>
                        )}
                        
                        <View style={styles.planHeader}>
                          <View style={[styles.planIconCircle, { backgroundColor: plan.color + '15' }]}>
                            <MaterialCommunityIcons name={plan.icon as any} size={22} color={plan.color} />
                          </View>
                          <View style={{ marginLeft: 12 }}>
                            <Text style={styles.planName}>{plan.name}</Text>
                            <Text style={styles.planPrice}>
                              <Text style={{ color: plan.color, fontWeight: '900', fontSize: 18 }}>₹{plan.price}</Text>
                              <Text style={{ color: '#94a3b8', fontSize: 10 }}> /month</Text>
                            </Text>
                          </View>
                        </View>

                        <View style={styles.featureList}>
                          {plan.features.map((f, i) => (
                            <View key={i} style={styles.featureRow}>
                              <Ionicons name={f.icon as any} size={14} color={plan.color + '80'} />
                              <Text style={styles.featureText}>{f.text}</Text>
                              {f.badge === 'trusted' && <Ionicons name="checkmark-circle" size={12} color="#10b981" style={{ marginLeft: 4 }} />}
                              {f.badge === 'star' && <Ionicons name="star" size={12} color="#2563EB" style={{ marginLeft: 4 }} />}
                              {f.tag && (
                                <View style={[styles.featureTag, { backgroundColor: f.tag === 'Guarantee' ? '#fff7ed' : '#f5f3ff' }]}>
                                  <Text style={[styles.featureTagText, { color: f.tag === 'Guarantee' ? '#f97316' : '#6d28d9' }]}>{f.tag}</Text>
                                </View>
                              )}
                            </View>
                          ))}
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* Subscription Duration */}
                  <View style={[styles.sectionHeader, { marginTop: 30 }]}>
                    <View>
                      <Text style={styles.sectionTitle}>Subscription Duration</Text>
                      <Text style={styles.sectionSubtitle}>Choose billing cycle that works best for you</Text>
                    </View>
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.durationScroll}>
                    {DURATIONS.filter(d => d.planId === selectedPlanId).map(duration => (
                      <TouchableOpacity 
                        key={duration.id}
                        style={[
                          styles.durationCard,
                          { borderColor: selectedDurationId === duration.id ? duration.color : '#f1f5f9' },
                          selectedDurationId === duration.id && { borderWidth: 2, backgroundColor: duration.color + '05' },
                          hasActivePlan && { opacity: 0.6 }
                        ]}
                        disabled={hasActivePlan}
                        onPress={() => setSelectedDurationId(duration.id)}
                      >
                        {duration.label !== '' && (
                          <View style={[styles.durationLabel, { backgroundColor: String(duration.id).includes('6') ? '#bc36ad' : '#6d28d9' }]}>
                            <Text style={styles.durationLabelText}>{duration.label}</Text>
                          </View>
                        )}
                        {duration.save !== '0%' && (
                          <View style={styles.saveBadge}>
                            <Text style={styles.saveBadgeText}>SAVE {duration.save}</Text>
                          </View>
                        )}
                        
                        <Text style={styles.durationTitle}>{duration.months} Month{duration.months > 1 ? 's' : ''}</Text>
                        <Text style={styles.durationMainPrice}>₹{duration.price.toLocaleString()}</Text>
                        {duration.save !== '0%' && (
                          <Text style={styles.durationOldPrice}>₹{duration.oldPrice.toLocaleString()}</Text>
                        )}
                        <View style={styles.divider} />
                        <Text style={styles.durationMonthly}>₹{duration.monthly} /month</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  {/* Choose Payment Option */}
                  <View style={[styles.sectionHeader, { marginTop: 30 }]}>
                    <View>
                      <Text style={styles.sectionTitle}>Choose Payment Option</Text>
                    </View>
                  </View>

                  <View style={styles.paymentOptionContainer}>
                    <TouchableOpacity 
                      style={[styles.paymentCard, paymentOption === 'auto' && styles.paymentCardActive, hasActivePlan && { opacity: 0.6 }]}
                      disabled={hasActivePlan}
                      onPress={() => setPaymentOption('auto')}
                    >
                      <View style={styles.radioCircle}>
                        {paymentOption === 'auto' && <View style={styles.radioInner} />}
                      </View>
                      <View style={styles.paymentContent}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Text style={styles.paymentName}>Auto Pay</Text>
                          <View style={styles.recommendedTag}>
                            <Text style={styles.recommendedTagText}>Recommended</Text>
                          </View>
                        </View>
                        <Text style={styles.paymentDesc}>Automatic monthly payments{"\n"}Cancel anytime</Text>
                      </View>
                      <View style={styles.paymentIconBox}>
                        <Ionicons name="sync-circle" size={32} color="#2563EB" />
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity 
                      style={[styles.paymentCard, paymentOption === 'one-time' && styles.paymentCardActive, hasActivePlan && { opacity: 0.6 }]}
                      disabled={hasActivePlan}
                      onPress={() => setPaymentOption('one-time')}
                    >
                      <View style={styles.radioCircle}>
                        {paymentOption === 'one-time' && <View style={styles.radioInner} />}
                      </View>
                      <View style={styles.paymentContent}>
                        <Text style={styles.paymentName}>One-time Payment</Text>
                        <Text style={styles.paymentDesc}>Pay full amount upfront{"\n"}No auto renewals</Text>
                      </View>
                      <View style={[styles.paymentIconBox, { backgroundColor: '#fdf4ff' }]}>
                        <Ionicons name="wallet" size={24} color="#2563EB" />
                      </View>
                    </TouchableOpacity>
                  </View>
                  {/* Purchased Plans History */}
                  <View style={styles.takenPlansSection}>
                    <Text style={styles.takenPlansTitle}>Purchased Plans History</Text>
                    {loadingHistory ? (
                      <ActivityIndicator size="small" color="#2563EB" style={{ marginVertical: 20 }} />
                    ) : takenPlans.length === 0 ? (
                      <View style={styles.noHistoryCard}>
                        <Ionicons name="card-outline" size={20} color="#94a3b8" />
                        <Text style={styles.noHistoryText}>No previous plan purchases found.</Text>
                      </View>
                    ) : (
                      <View style={styles.historyList}>
                        {takenPlans.map((item) => (
                          <View key={item.id} style={styles.historyCard}>
                            <View style={styles.historyHeader}>
                              <Text style={styles.historyPlanName}>
                                {item.planName || (item.planId === 'big' ? 'Premium Plan' : item.planId === 'small' ? 'Smart Plan' : 'Upgrade Plan')}
                              </Text>
                              <Text style={styles.historyPrice}>₹{item.amount}</Text>
                            </View>
                            <View style={styles.historyDetails}>
                              <Text style={styles.historyMeta}>
                                Duration: {item.duration || 'N/A'} • {item.paymentMethod || 'Razorpay'}
                              </Text>
                              <Text style={styles.historyDate}>
                                {item.createdAt ? new Date(item.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'N/A'}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                </>
              )}

            </ScrollView>
          )}

          {/* Footer (only visible when verified & business exists) */}
          {!loadingBiz && businesses.length > 0 && isBusinessVerified && (
            <View style={styles.footer}>
              <View style={styles.footerSummary}>
                <View>
                  <Text style={styles.youPayLabel}>You Pay Today</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={styles.totalPrice}>₹{selectedDuration?.price.toLocaleString()}</Text>
                    {((selectedDuration?.oldPrice || 0) - (selectedDuration?.price || 0)) > 0 && (
                      <View style={styles.saveFooterBadge}>
                        <Text style={styles.saveFooterText}>You Save ₹{(selectedDuration?.oldPrice || 0) - (selectedDuration?.price || 0)}</Text>
                      </View>
                    )}
                  </View>
                </View>
                <TouchableOpacity style={styles.planDropdown} disabled={hasActivePlan}>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.planDropdownLabel}>Plan</Text>
                    <Text style={styles.planDropdownValue}>{selectedPlan?.name} - {selectedDuration?.months} Months</Text>
                  </View>
                  <Ionicons name="chevron-down" size={16} color="#64748b" style={{ marginLeft: 8 }} />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.payBtn, hasActivePlan && styles.payBtnDisabled]}
                onPress={handleContinue}
                disabled={loading || hasActivePlan}
              >
                {loading ? <ActivityIndicator color="white" /> : hasActivePlan ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="lock-closed" size={20} color="white" />
                    <Text style={styles.payBtnText}>Upgrade Locked (Plan Active)</Text>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={styles.payBtnText}>Continue to Payment</Text>
                    <Ionicons name="arrow-forward" size={20} color="white" />
                  </View>
                )}
              </TouchableOpacity>
            </View>
          )}

        </SafeAreaView>
        <Toast />
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ffffff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 10,
    backgroundColor: '#dfe9ff',
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc'
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '900', color: '#1e293b' },
  
  verifyBanner: { marginHorizontal: 20, marginTop: 10, marginBottom: 15, borderRadius: 20, overflow: 'hidden' },
  verifyGradient: { padding: 15, flexDirection: 'row', alignItems: 'center' },
  verifyIconBox: { 
    width: 48, 
    height: 48, 
    borderRadius: 24, 
    backgroundColor: '#ffffff', 
    alignItems: 'center', 
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 2
  },
  verifyContent: { flex: 1, marginLeft: 12 },
  verifyTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  verifyTitle: { fontSize: 14, fontWeight: '900', color: '#1e293b', marginRight: 6 },
  verifiedBadge: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#2563EB', 
    paddingHorizontal: 6, 
    paddingVertical: 2, 
    borderRadius: 12 
  },
  verifiedBadgeText: { color: 'white', fontSize: 8, fontWeight: '900', marginLeft: 2 },
  verifySubtitle: { fontSize: 10, color: '#64748b', fontWeight: '600', marginBottom: 6 },
  verifyPriceText: { flexDirection: 'row', alignItems: 'baseline' },
  verifyDeco: { position: 'absolute', right: -5, top: -5, width: 60, height: 60 },

  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 20, marginBottom: 15 },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: '#1e293b' },
  sectionSubtitle: { fontSize: 11, color: '#94a3b8', fontWeight: '600', marginTop: 2 },
  gstTag: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#fff1fe', 
    paddingHorizontal: 8, 
    paddingVertical: 5, 
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bc36ad20'
  },
  gstTagText: { color: '#2563EB', fontSize: 9, fontWeight: '900', marginLeft: 4 },

  planCardRow: { flexDirection: 'row', paddingHorizontal: 15, paddingTop: 15, paddingBottom: 5, gap: 10 },
  planCard: { 
    flex: 1, 
    backgroundColor: 'white', 
    borderRadius: 20, 
    padding: 12, 
    borderWidth: 1, 
    borderColor: '#f1f5f9',
    shadowColor: '#000',
    shadowOpacity: 0.02,
    shadowRadius: 10,
    elevation: 2,
    position: 'relative'
  },
  popularRibbon: { 
    position: 'absolute', 
    top: -10, 
    right: 15, 
    backgroundColor: '#2563EB', 
    paddingHorizontal: 10, 
    paddingVertical: 4, 
    borderRadius: 8,
    zIndex: 10
  },
  popularRibbonText: { color: 'white', fontSize: 8, fontWeight: '900' },
  planHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  planIconCircle: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  planName: { fontSize: 14, fontWeight: '900', color: '#1e293b' },
  planPrice: { marginTop: 2 },
  
  featureList: { gap: 8 },
  featureRow: { flexDirection: 'row', alignItems: 'center' },
  featureText: { fontSize: 9, color: '#475569', fontWeight: '700', marginLeft: 6, flexShrink: 1 },
  featureTag: { marginLeft: 'auto', paddingHorizontal: 4, paddingVertical: 2, borderRadius: 4 },
  featureTagText: { fontSize: 7, fontWeight: '900' },

  durationScroll: { paddingLeft: 20, paddingTop: 15, paddingBottom: 10, marginTop: 10 },
  durationCard: { 
    width: 140, 
    backgroundColor: 'white', 
    borderRadius: 20, 
    padding: 15, 
    marginRight: 12, 
    borderWidth: 1, 
    borderColor: '#f1f5f9',
    position: 'relative'
  },
  durationLabel: { position: 'absolute', top: -10, right: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  durationLabelText: { color: 'white', fontSize: 8, fontWeight: '900' },
  saveBadge: { position: 'absolute', top: -10, left: 10, backgroundColor: '#f97316', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  saveBadgeText: { color: 'white', fontSize: 8, fontWeight: '900' },
  durationTitle: { fontSize: 13, fontWeight: '900', color: '#1e293b', marginTop: 5 },
  durationMainPrice: { fontSize: 20, fontWeight: '900', color: '#2563EB', marginTop: 4 },
  durationOldPrice: { fontSize: 11, color: '#94a3b8', fontWeight: '600', textDecorationLine: 'line-through', marginTop: 2 },
  divider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 10 },
  durationMonthly: { fontSize: 10, color: '#64748b', fontWeight: '700' },

  paymentOptionContainer: { paddingHorizontal: 20, gap: 12 },
  paymentCard: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#f8fafc', 
    borderRadius: 20, 
    padding: 15, 
    borderWidth: 1, 
    borderColor: '#f1f5f9' 
  },
  paymentCardActive: { borderColor: '#2563EB', backgroundColor: '#fff7ff', borderWidth: 2 },
  radioCircle: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#cbd5e1', alignItems: 'center', justifyContent: 'center', marginRight: 15 },
  radioInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#2563EB' },
  paymentContent: { flex: 1 },
  paymentName: { fontSize: 14, fontWeight: '900', color: '#1e293b' },
  paymentDesc: { fontSize: 10, color: '#94a3b8', fontWeight: '600', marginTop: 4, lineHeight: 14 },
  recommendedTag: { backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginLeft: 10 },
  recommendedTagText: { color: '#166534', fontSize: 8, fontWeight: '900' },
  paymentIconBox: { width: 50, height: 50, borderRadius: 15, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' },

  footer: { 
    position: 'absolute', 
    bottom: 0, 
    width: '100%', 
    backgroundColor: 'white', 
    padding: 20, 
    borderTopWidth: 1, 
    borderTopColor: '#f1f5f9',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 20
  },
  footerSummary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  youPayLabel: { fontSize: 11, color: '#64748b', fontWeight: '700' },
  totalPrice: { fontSize: 24, fontWeight: '900', color: '#1e293b' },
  saveFooterBadge: { backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, marginLeft: 10 },
  saveFooterText: { color: '#166534', fontSize: 9, fontWeight: '900' },
  planDropdown: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc', padding: 8, borderRadius: 12 },
  planDropdownLabel: { fontSize: 8, color: '#94a3b8', fontWeight: '900' },
  planDropdownValue: { fontSize: 11, fontWeight: '900', color: '#1e293b' },
  
  payBtn: { 
    height: 60, 
    backgroundColor: '#2563EB', 
    borderRadius: 20, 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    gap: 12,
    shadowColor: '#2563EB',
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 8
  },
  payBtnText: { color: 'white', fontSize: 16, fontWeight: '900' },
  trustText: { fontSize: 9, color: '#94a3b8', fontWeight: '800' },
  dot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: '#cbd5e1' },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 12,
    fontWeight: '600',
  },
  businessSelectorSection: {
    paddingHorizontal: 20,
    marginTop: 15,
    marginBottom: 10,
  },
  businessSelectorTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#1e293b',
    marginBottom: 10,
  },
  businessScrollContainer: {
    gap: 10,
    paddingVertical: 5,
  },
  businessSelectCard: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    minWidth: 150,
  },
  businessSelectCardActive: {
    borderColor: '#2563EB',
    backgroundColor: '#eff6ff',
  },
  businessCardName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
  },
  businessCardNameActive: {
    color: '#2563EB',
  },
  businessCardPlan: {
    fontSize: 10,
    color: '#94a3b8',
    fontWeight: '600',
    marginTop: 4,
  },
  gateCard: {
    marginHorizontal: 20,
    marginTop: 10,
    marginBottom: 20,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
  },
  gateGradient: {
    padding: 20,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  gateIconBox: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: '#ffedd5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  gateContent: {
    flex: 1,
  },
  gateTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#ea580c',
    marginBottom: 6,
  },
  gateDesc: {
    fontSize: 12,
    color: '#9a3412',
    fontWeight: '600',
    lineHeight: 18,
    marginBottom: 16,
  },
  gateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ea580c',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
    alignSelf: 'flex-start',
  },
  gateBtnText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '800',
  },
  activePlanCard: {
    marginHorizontal: 20,
    marginTop: 10,
    marginBottom: 20,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#93c5fd',
  },
  activePlanGradient: {
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  activePlanIconBox: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  activePlanContent: {
    flex: 1,
  },
  activePlanTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#1e3a8a',
    marginBottom: 2,
  },
  activePlanDesc: {
    fontSize: 14,
    color: '#2563eb',
    fontWeight: '700',
    marginBottom: 4,
  },
  activePlanExpiry: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  payBtnDisabled: {
    backgroundColor: '#94a3b8',
    shadowColor: '#94a3b8',
    opacity: 0.8,
  },
  takenPlansSection: {
    paddingHorizontal: 20,
    marginTop: 35,
    marginBottom: 30,
  },
  takenPlansTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#1e293b',
    marginBottom: 15,
  },
  noHistoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderStyle: 'dashed',
    borderRadius: 16,
    padding: 16,
    gap: 10,
    justifyContent: 'center',
  },
  noHistoryText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  historyList: {
    gap: 12,
  },
  historyCard: {
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    shadowColor: '#000',
    shadowOpacity: 0.01,
    shadowRadius: 5,
    elevation: 1,
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  historyPlanName: {
    fontSize: 13,
    fontWeight: '900',
    color: '#1e293b',
  },
  historyPrice: {
    fontSize: 13,
    fontWeight: '900',
    color: '#2563EB',
  },
  historyDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyMeta: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600',
  },
  historyDate: {
    fontSize: 10,
    color: '#94a3b8',
    fontWeight: '600',
  },
});
